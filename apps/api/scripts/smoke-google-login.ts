import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {strict as assert} from "node:assert";
import {inArray} from "drizzle-orm";
import {exportJWK,generateKeyPair,SignJWT} from "jose";
import {db,sqlClient} from "../src/db/client.js";
import {properties,rooms,leases,users} from "../src/db/schema.js";

// A stand-in for Google's public keys; the real provider is never called.
const {publicKey,privateKey}=await generateKeyPair("RS256"),jwk={...await exportJWK(publicKey),kid:"smoke",alg:"RS256"};
const google=createServer((_q,s)=>{s.setHeader("content-type","application/json");s.end(JSON.stringify({keys:[jwk]}));}).listen(8099,"127.0.0.1");
const base="http://127.0.0.1:8088",clientId="smoke.apps.googleusercontent.com",tag=Date.now().toString();
const child=spawn("node",["--import","tsx","src/index.ts"],{stdio:"ignore",env:{...process.env,GOOGLE_CLIENT_ID:clientId,
 GOOGLE_TEST_JWKS_URL:"http://127.0.0.1:8099/",SUPER_ADMIN_GOOGLE_EMAIL:"Root@gmail.com"}});
const subjects=["owner","root","tenant"].map(x=>x+tag);
async function begin(section=""){
 const r=await fetch(base+"/v1/auth/google/start"+(section?"?section="+encodeURIComponent(section):""),{redirect:"manual"});
 assert.equal(r.status,303);
 const to=new URL(r.headers.get("location")!),set=r.headers.get("set-cookie")!;
 assert.equal(to.origin,"https://accounts.google.com");assert.match(set,/HttpOnly/);assert.match(set,/Secure/);
 return {cookie:set.split(";")[0],state:to.searchParams.get("state")!,nonce:to.searchParams.get("nonce")!,redirect:to.searchParams.get("redirect_uri")!};
}
const sign=(sub:string,nonce:string,email:string)=>new SignJWT({sub,nonce,name:"Smoke "+sub,email,email_verified:true}).setProtectedHeader({alg:"RS256",kid:"smoke"})
 .setIssuer("https://accounts.google.com").setAudience(clientId).setIssuedAt().setExpirationTime("1h").sign(privateKey);
async function finish(cookie:string,fields:Record<string,string>){
 const r=await fetch(base+"/v1/auth/google/callback",{method:"POST",redirect:"manual",headers:{origin:"https://accounts.google.com",cookie},body:new URLSearchParams(fields)});
 const session=r.headers.getSetCookie().find(x=>x.startsWith("apartment_session="))?.split(";")[0];
 return {status:r.status,search:new URL(r.headers.get("location")!).search,session};
}
const call=async(path:string,cookie:string,method="GET",body?:unknown)=>{const r=await fetch(base+path,{method,headers:{cookie,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json() as any};};
let orgId="";
try{
 let up=false;for(let i=0;i<75&&!up;i++){try{up=(await fetch(base+"/readyz")).ok;}catch{}if(!up)await new Promise(r=>setTimeout(r,120));}
 assert.ok(up,"API must start");
 const a=await begin("tenant");
 assert.ok(a.redirect.endsWith("/v1/auth/google/callback"));
 const good=await sign(subjects[0],a.nonce,"owner@gmail.com");
 assert.equal((await finish("",{state:a.state,id_token:good})).session,undefined,"no cookie, no session");
 assert.equal((await finish(a.cookie,{state:"x".repeat(43),id_token:good})).search,"?login=expired","wrong state");
 const b=await begin();
 assert.equal((await finish(b.cookie,{state:b.state,id_token:good})).search,"?login=failed","token of another browser");
 assert.equal((await finish(b.cookie,{state:b.state,error:"access_denied"})).search,"?login=cancelled");
 const ok=await finish(a.cookie,{state:a.state,id_token:good});
 assert.equal(ok.status,303);assert.equal(ok.search,"?section=tenant");assert.ok(ok.session);
 const me=await call("/v1/me",ok.session!);
 assert.equal(me.status,200);assert.equal(me.body.role,"USER");
 const org=await call("/v1/organizations",ok.session!,"POST",{name:"Google smoke "+tag});
 assert.ok([200,201].includes(org.status),JSON.stringify(org.body));orgId=org.body.id;
 const r=await begin("https://evil.example");
 const root=await finish(r.cookie,{state:r.state,id_token:await sign(subjects[1],r.nonce,"root@gmail.com")});
 assert.equal(root.search,"","unknown section is dropped");
 assert.equal((await call("/v1/me",root.session!)).body.role,"SUPER_ADMIN");
 const again=await begin(),same=await finish(again.cookie,{state:again.state,id_token:await sign(subjects[0],again.nonce,"owner@gmail.com")});
 assert.equal((await call("/v1/me",same.session!)).body.id,me.body.id,"the same person keeps one account");
 // A Google tenant can use the portal but can never be a LINE recipient.
 const t=await begin(),tenant=await finish(t.cookie,{state:t.state,id_token:await sign(subjects[2],t.nonce,"tenant@gmail.com")});
 const [p]=await db.insert(properties).values({organizationId:orgId,name:"G",rentSatang:1,waterSatangPerUnit:1,electricSatangPerUnit:1}).returning();
 const [room]=await db.insert(rooms).values({organizationId:orgId,propertyId:p.id,number:"G1",status:"OCCUPIED"}).returning();
 const [lease]=await db.insert(leases).values({organizationId:orgId,propertyId:p.id,roomId:room.id,tenantName:"G",tenantLineSubject:"google:"+subjects[2],startDate:"2026-10-01"}).returning();
 assert.equal((await call("/v1/tenant/leases",tenant.session!)).body.length,1);
 assert.deepEqual((await call("/v1/tenant/notification-consents",tenant.session!)).body,[]);
 const consent=await call(`/v1/tenant/leases/${lease.id}/notification-consent`,tenant.session!,"PUT",{enabled:true,policyVersion:"2026-11-v1",acknowledgedPurpose:true});
 assert.equal(consent.status,409);assert.equal(consent.body.error,"LINE_ACCOUNT_REQUIRED");
 // Other changing requests still refuse a foreign origin.
 assert.equal((await fetch(base+"/v1/organizations",{method:"POST",headers:{cookie:ok.session!,origin:"https://accounts.google.com","content-type":"application/json"},body:"{}"})).status,403);
 assert.equal((await call("/v1/auth/logout",ok.session!,"POST",{})).status,200);
 assert.equal((await call("/v1/me",ok.session!)).status,401);
 await db.update(users).set({status:"DISABLED"}).where(inArray(users.lineSubject,["google:"+subjects[2]]));
 const d=await begin();assert.equal((await finish(d.cookie,{state:d.state,id_token:await sign(subjects[2],d.nonce,"tenant@gmail.com")})).search,"?login=disabled");
 console.log("PASS Google sign-in: state, nonce, signature, one account per person, administrator e-mail, no LINE consent, logout");
}finally{child.kill("SIGTERM");google.close();await sqlClient.end();}
