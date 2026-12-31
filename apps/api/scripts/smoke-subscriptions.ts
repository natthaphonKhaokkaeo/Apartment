/** Plans against a real PostgreSQL: limits, races, who may do what, approval and expiry. */
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {strict as assert} from "node:assert";
import {and,eq} from "drizzle-orm";
import {db,sqlClient} from "../src/db/client.js";
import {auditLogs,memberships,organizationSubscriptions,rooms,sessions,staffInvitations,users} from "../src/db/schema.js";
import {newSessionToken,tokenHash} from "../src/security.js";
if(!process.env.APARTMENT_COVERAGE_ROOT||!process.env.DATABASE_URL?.includes("isolated_coverage_only@127.0.0.1:"))throw Error("DISPOSABLE_DATABASE_REQUIRED");
const base="http://127.0.0.1:8088";
const child=spawn("node",["--import","tsx","src/index.ts"],{cwd:process.cwd(),stdio:"ignore",
 env:{...process.env,BILLING_PROMPTPAY_ID:"0812345678",BILLING_PROMPTPAY_NAME:"Synthetic",RATE_LIMIT_PER_MINUTE:"1000",TRUST_FORWARDED_FOR:"true"}});
let ip=0;
async function call(path:string,token?:string,method="GET",body?:unknown){
 // A new address per call: the per-route limits are not what this script measures.
 const r=await fetch(base+path,{method,headers:{"x-forwarded-for":`198.51.100.${++ip%250}, 172.68.0.${ip%250}`,
  ...(token?{cookie:"apartment_session="+token}:{}),...(body===undefined?{}:{"content-type":"application/json"})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})});
 const text=await r.text();let json:any=text;try{json=JSON.parse(text);}catch{/* CSV */}
 return {status:r.status,body:json};
}
const expectCode=(r:{status:number;body:any},status:number,error?:string)=>{
 assert.equal(r.status,status,JSON.stringify(r));if(error)assert.equal(r.body.error,error);return r.body;};
async function account(name:string,platformRole="USER"){
 const [u]=await db.insert(users).values({lineSubject:"sub-"+randomUUID(),displayName:name,platformRole}).returning();
 const token=newSessionToken();
 await db.insert(sessions).values({userId:u.id,tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+300000)});
 return {id:u.id,token};
}
const price={rentSatang:1000,waterSatangPerUnit:100,electricSatangPerUnit:100};
async function main(){
 let ready=false;for(let i=0;i<100&&!ready;i++){try{ready=(await fetch(base+"/readyz")).ok;}catch{/* starting */}
  if(!ready)await new Promise(r=>setTimeout(r,150));}
 assert.ok(ready);
 const [owner,outsider,admin,manager,extra]=await Promise.all([account("Owner"),account("Outsider"),
  account("Admin","SUPER_ADMIN"),account("Manager"),account("Extra")]);
 const pub=expectCode(await call("/v1/public/config"),200);
 assert.deepEqual(pub.plans.map((p:any)=>p.code),["FREE","PRO","BUSINESS"]);

 const org=expectCode(await call("/v1/organizations",owner.token,"POST",{name:"Plan smoke"}),201);
 expectCode(await call("/v1/organizations",owner.token,"POST",{name:"Second free"}),402,"PLAN_LIMIT_ORGANIZATIONS");
 // Two simultaneous first organizations must not both succeed.
 const race=await Promise.all([1,2,3].map(n=>call("/v1/organizations",extra.token,"POST",{name:"Race "+n})));
 assert.deepEqual(race.map(r=>r.status).sort(),[201,402,402]);

 const orgPath="/v1/organizations/"+org.id,sub=orgPath+"/subscription";
 const property=expectCode(await call(orgPath+"/properties",owner.token,"POST",{name:"One",...price}),201);
 expectCode(await call(orgPath+"/properties",owner.token,"POST",{name:"Two",...price}),402,"PLAN_LIMIT_PROPERTIES");
 const roomPath="/v1/properties/"+property.id+"/rooms";
 for(let n=1;n<=8;n++)expectCode(await call(roomPath,owner.token,"POST",{number:"R"+n}),201);
 // Two places left, six simultaneous requests: exactly two may win.
 const burst=await Promise.all([1,2,3,4,5,6].map(n=>call(roomPath,owner.token,"POST",{number:"B"+n})));
 assert.equal(burst.filter(r=>r.status===201).length,2,JSON.stringify(burst.map(r=>r.status)));
 assert.equal(burst.filter(r=>r.status===402).length,4);
 assert.equal(await db.$count(rooms,eq(rooms.organizationId,org.id)),10);

 const batch="/v1/properties/"+property.id+"/billing-batch-runs/preview";
 expectCode(await call(batch,owner.token,"POST",{start:"2026-02-01",endExclusive:"2026-03-01"}),402,"PLAN_FEATURE_BULK_BILLING");
 expectCode(await call("/v1/properties/"+property.id+"/receivables.csv",owner.token),402,"PLAN_FEATURE_DATA_EXPORT");
 // A stranger learns nothing about the plan.
 expectCode(await call(batch,outsider.token,"POST",{start:"2026-02-01",endExclusive:"2026-03-01"}),403);
 expectCode(await call(sub,outsider.token),403);expectCode(await call(sub),401);

 // Members: one place on FREE.
 const invite=async(userId:string)=>(await db.insert(staffInvitations).values({organizationId:org.id,role:"MANAGER",
  tokenHash:randomUUID(),expiresAt:new Date(Date.now()+300000),createdBy:owner.id,claimedBy:userId,claimedAt:new Date()}).returning())[0].id;
 const approve=(id:string)=>call(orgPath+"/staff/invitations/"+id+"/approve",owner.token,"POST");
 expectCode(await approve(await invite(manager.id)),200);
 const waiting=await invite(outsider.id);
 expectCode(await approve(waiting),402,"PLAN_LIMIT_MEMBERS");

 const view=expectCode(await call(sub,owner.token),200);
 assert.equal(view.plan.code,"FREE");assert.deepEqual(view.usage,{properties:1,rooms:10,members:1,lineMessagesPerMonth:0});
 const asManager=expectCode(await call(sub,manager.token),200);assert.equal(asManager.canManage,false);

 // Requesting: owner only, one open request, price decided by the server.
 const wanted={plan:"PRO",interval:"MONTHLY"};
 expectCode(await call(sub+"/requests",manager.token,"POST",wanted),403,"SUBSCRIPTION_OWNER_REQUIRED");
 expectCode(await call(sub+"/requests",owner.token,"POST",{...wanted,amountSatang:1}),400);
 expectCode(await call(sub+"/requests",owner.token,"POST",{plan:"FREE",interval:"MONTHLY"}),400);
 const made=expectCode(await call(sub+"/requests",owner.token,"POST",wanted),201);
 assert.equal(made.request.amountSatang,29900);assert.match(made.payment.promptPayPayload,/5406299\.00/);
 expectCode(await call(sub+"/requests",owner.token,"POST",wanted),409,"SUBSCRIPTION_REQUEST_PENDING");
 const requestPath=sub+"/requests/"+made.request.id;
 expectCode(await call(requestPath+"/transfer",owner.token,"POST",{transferReference:"ref-123456"}),200);
 assert.equal(expectCode(await call(sub,manager.token),200).payment,null);

 // Approval: administrators only, exactly once even when clicked twice at the same time.
 const decide=(token:string,id:string,decision="APPROVE")=>call("/v1/admin/subscriptions/requests/"+id+"/decision",token,"POST",{decision,note:"checked"});
 expectCode(await decide(owner.token,made.request.id),403,"SUPER_ADMIN_REQUIRED");
 expectCode(await call("/v1/admin/subscriptions",owner.token),403);
 assert.equal(expectCode(await call("/v1/admin/subscriptions/requests",admin.token),200).length,1);
 const twice=await Promise.all([decide(admin.token,made.request.id),decide(admin.token,made.request.id)]);
 assert.deepEqual(twice.map(r=>r.status).sort(),[200,409]);
 const active=expectCode(await call(sub,owner.token),200);
 assert.equal(active.plan.code,"PRO");assert.equal(active.state,"ACTIVE");
 const days=(new Date(active.currentPeriodEnd).getTime()-Date.now())/86400000;assert.ok(days>27&&days<32,String(days));

 // What was refused now works.
 expectCode(await call(roomPath,owner.token,"POST",{number:"P1"}),201);
 expectCode(await call(orgPath+"/properties",owner.token,"POST",{name:"Two",...price}),201);
 expectCode(await approve(waiting),200);
 expectCode(await call(batch,owner.token,"POST",{start:"2026-02-01",endExclusive:"2026-03-01"}),400,"IDEMPOTENCY_KEY_REQUIRED");
 expectCode(await call("/v1/properties/"+property.id+"/receivables.csv",owner.token),200);

 // The same bank transfer cannot pay for a second request.
 const second=expectCode(await call(sub+"/requests",owner.token,"POST",{plan:"PRO",interval:"YEARLY"}),201).request;
 expectCode(await call(sub+"/requests/"+second.id+"/transfer",owner.token,"POST",{transferReference:"REF-123456"}),409,"DUPLICATE_RESOURCE");
 expectCode(await call(sub+"/requests/"+second.id+"/cancel",owner.token,"POST"),200);
 expectCode(await decide(admin.token,second.id),409,"SUBSCRIPTION_REQUEST_NOT_PENDING");

 // Expiry: nothing is lost, only growth stops.
 await db.update(organizationSubscriptions).set({currentPeriodEnd:new Date(Date.now()-10*86400000)}).where(eq(organizationSubscriptions.organizationId,org.id));
 const lapsed=expectCode(await call(sub,owner.token),200);assert.equal(lapsed.state,"EXPIRED");assert.equal(lapsed.plan.code,"FREE");
 assert.equal(expectCode(await call(roomPath,owner.token),200).length,11);
 expectCode(await call(roomPath,owner.token,"POST",{number:"X"}),402,"PLAN_LIMIT_ROOMS");

 // Administrator grant without an end date, with a reason in the audit log.
 const grant="/v1/admin/organizations/"+org.id+"/subscription";
 expectCode(await call(grant,owner.token,"PUT",{plan:"BUSINESS",months:null,reason:"self service"}),403);
 expectCode(await call(grant,admin.token,"PUT",{plan:"BUSINESS",months:null,reason:"Synthetic partner"}),200);
 expectCode(await call(sub+"/requests",owner.token,"POST",wanted),409,"SUBSCRIPTION_HAS_NO_EXPIRY");
 assert.equal(await db.$count(auditLogs,and(eq(auditLogs.organizationId,org.id),eq(auditLogs.action,"SUBSCRIPTION_SET_BY_ADMIN"))),1);
 const listed=expectCode(await call("/v1/admin/subscriptions?search=Plan%20smoke",admin.token),200);
 assert.equal(listed[0].rooms,11);assert.equal(listed[0].properties,2);assert.equal(listed[0].plan,"BUSINESS");
 assert.equal(expectCode(await call("/v1/admin/subscriptions?search=%25",admin.token),200).length,0);
 assert.ok(await db.$count(memberships,eq(memberships.organizationId,org.id))>=3);
 console.log("SUBSCRIPTIONS_SMOKE_PASS");
}
try{await main();}finally{
 const closed=new Promise(r=>child.once("exit",r));child.kill("SIGTERM");await closed;await sqlClient.end();
}
