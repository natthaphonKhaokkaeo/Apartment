import type {FastifyInstance} from "fastify";
import {and,asc,count,desc,eq,ilike,sql} from "drizzle-orm";
import {z} from "zod";
import {config} from "../config.js";
import {db} from "../db/client.js";
import {auditLogs,memberships,organizations,organizationSubscriptions,properties,rooms,subscriptionRequests,users} from "../db/schema.js";
import {AppError,requireActor,requireAdmin,requireOrg,type Actor} from "../security.js";
import {notifyOrganizationMembersTx} from "../services/org-notifications.js";
import {addMonths,effectivePlan,nextPeriodEnd,planPrice,PLANS,PLAN_CODES,type PaidPlanCode} from "../services/plans.js";
import {buildPromptPayPayload} from "../services/promptpay.js";
import {getStoredSubscription,getUsage,lockOrganizationTx} from "../services/subscriptions.js";

const uuid=z.uuid();
const orgParams=z.object({orgId:uuid});
const requestParams=z.object({requestId:uuid});
const paid=z.enum(["PRO","BUSINESS"]);
const writeLimit={config:{rateLimit:{max:10,timeWindow:"1 minute"}}};
type RequestRow=typeof subscriptionRequests.$inferSelect;

async function isOwner(actor:Actor,organizationId:string){
 const [member]=await db.select({id:memberships.id}).from(memberships).where(and(
  eq(memberships.organizationId,organizationId),eq(memberships.userId,actor.id),
  eq(memberships.role,"OWNER"),eq(memberships.status,"ACTIVE"))).limit(1);
 return !!member;
}
async function requireOwner(actor:Actor,organizationId:string){
 await requireOrg(actor,organizationId);
 if(!await isOwner(actor,organizationId))throw new AppError(403,"SUBSCRIPTION_OWNER_REQUIRED");
}
const present=(r:RequestRow)=>({id:r.id,plan:r.plan,interval:r.billingInterval,amountSatang:r.amountSatang,
 status:r.status,transferReference:r.transferReference,reviewNote:r.reviewNote,createdAt:r.createdAt,reviewedAt:r.reviewedAt});
/** Display-only QR for the exact price. It proves nothing: an administrator checks the account. */
const payment=(r:RequestRow|undefined)=>r&&r.status==="PENDING"&&config.BILLING_PROMPTPAY_ID?{
 accountName:config.BILLING_PROMPTPAY_NAME??"",promptPayPayload:buildPromptPayPayload(config.BILLING_PROMPTPAY_ID,r.amountSatang)}:null;

export async function registerSubscriptionRoutes(app:FastifyInstance){
 /** Everything the public page needs. Contains no secret: the LIFF ID is visible in every LIFF link. */
 app.get("/v1/public/config",async(_req,reply)=>{
  reply.header("cache-control","public, max-age=60");
  return {liffId:config.VITE_LIFF_ID||null,googleLogin:!!config.GOOGLE_CLIENT_ID,lineMessaging:config.LINE_OUTBOUND_MODE==="live",supportContact:config.SUPPORT_CONTACT??null,
   plans:PLAN_CODES.map(code=>PLANS[code])};
 });
 app.get("/v1/organizations/:orgId/subscription",async(req,reply)=>{
  const actor=await requireActor(req),{orgId}=orgParams.parse(req.params);
  await requireOrg(actor,orgId);
  const [stored,usage,history,owner]=await Promise.all([getStoredSubscription(orgId),getUsage(orgId),
   db.select().from(subscriptionRequests).where(eq(subscriptionRequests.organizationId,orgId))
    .orderBy(desc(subscriptionRequests.createdAt)).limit(10),isOwner(actor,orgId)]);
  const state=effectivePlan(stored),pending=history.find(r=>r.status==="PENDING");
  reply.header("cache-control","private, no-store");
  return {plan:PLANS[state.plan],state:state.state,subscribedPlan:stored?.plan??"FREE",
   currentPeriodEnd:stored?.currentPeriodEnd??null,usage,canManage:owner,
   pendingRequest:pending?present(pending):null,payment:owner?payment(pending):null,
   history:owner?history.filter(r=>r.status!=="PENDING").map(present):[]};
 });
 app.post("/v1/organizations/:orgId/subscription/requests",writeLimit,async(req,reply)=>{
  const actor=await requireActor(req),{orgId}=orgParams.parse(req.params);
  await requireOwner(actor,orgId);
  const body=z.object({plan:paid,interval:z.enum(["MONTHLY","YEARLY"])}).strict().parse(req.body);
  const created=await db.transaction(async tx=>{
   await lockOrganizationTx(tx,orgId);
   const stored=await getStoredSubscription(orgId,tx);
   if(stored&&stored.plan!=="FREE"&&stored.currentPeriodEnd===null)throw new AppError(409,"SUBSCRIPTION_HAS_NO_EXPIRY");
   const [open]=await tx.select({id:subscriptionRequests.id}).from(subscriptionRequests).where(and(
    eq(subscriptionRequests.organizationId,orgId),eq(subscriptionRequests.status,"PENDING"))).limit(1);
   if(open)throw new AppError(409,"SUBSCRIPTION_REQUEST_PENDING");
   const [row]=await tx.insert(subscriptionRequests).values({organizationId:orgId,plan:body.plan,
    billingInterval:body.interval,amountSatang:planPrice(body.plan,body.interval),requestedBy:actor.id}).returning();
   await tx.insert(auditLogs).values({actorId:actor.id,organizationId:orgId,action:"SUBSCRIPTION_REQUESTED",
    targetId:row.id,metadata:{plan:row.plan,interval:row.billingInterval,amountSatang:row.amountSatang}});
   return row;
  });
  return reply.code(201).send({request:present(created),payment:payment(created)});
 });
 app.post("/v1/organizations/:orgId/subscription/requests/:requestId/transfer",writeLimit,async req=>{
  const actor=await requireActor(req),{orgId}=orgParams.parse(req.params),{requestId}=requestParams.parse(req.params);
  await requireOwner(actor,orgId);
  const {transferReference}=z.object({transferReference:z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{6,60}$/)}).strict().parse(req.body);
  // One bank transfer can pay for one request only; the unique index makes a second use a 409.
  const [row]=await db.update(subscriptionRequests).set({transferReference}).where(and(
   eq(subscriptionRequests.id,requestId),eq(subscriptionRequests.organizationId,orgId),
   eq(subscriptionRequests.status,"PENDING"))).returning();
  if(!row)throw new AppError(409,"SUBSCRIPTION_REQUEST_NOT_PENDING");
  return {request:present(row)};
 });
 app.post("/v1/organizations/:orgId/subscription/requests/:requestId/cancel",writeLimit,async req=>{
  const actor=await requireActor(req),{orgId}=orgParams.parse(req.params),{requestId}=requestParams.parse(req.params);
  await requireOwner(actor,orgId);
  const [row]=await db.update(subscriptionRequests).set({status:"CANCELLED",reviewedAt:new Date()}).where(and(
   eq(subscriptionRequests.id,requestId),eq(subscriptionRequests.organizationId,orgId),
   eq(subscriptionRequests.status,"PENDING"))).returning();
  if(!row)throw new AppError(409,"SUBSCRIPTION_REQUEST_NOT_PENDING");
  return {request:present(row)};
 });

 app.get("/v1/admin/subscriptions/requests",async(req,reply)=>{
  requireAdmin(await requireActor(req));
  reply.header("cache-control","private, no-store");
  const rows=await db.select({request:subscriptionRequests,organizationName:organizations.name,requesterName:users.displayName})
   .from(subscriptionRequests).innerJoin(organizations,eq(organizations.id,subscriptionRequests.organizationId))
   .innerJoin(users,eq(users.id,subscriptionRequests.requestedBy))
   .where(eq(subscriptionRequests.status,"PENDING")).orderBy(asc(subscriptionRequests.createdAt)).limit(100);
  return rows.map(r=>({...present(r.request),organizationId:r.request.organizationId,
   organizationName:r.organizationName,requesterName:r.requesterName}));
 });
 app.post("/v1/admin/subscriptions/requests/:requestId/decision",writeLimit,async req=>{
  const actor=await requireActor(req);requireAdmin(actor);
  const {requestId}=requestParams.parse(req.params);
  const body=z.object({decision:z.enum(["APPROVE","REJECT"]),note:z.string().trim().min(4).max(300)}).strict().parse(req.body);
  return db.transaction(async tx=>{
   const [found]=await tx.select({orgId:subscriptionRequests.organizationId}).from(subscriptionRequests)
    .where(eq(subscriptionRequests.id,requestId)).limit(1);
   if(!found)throw new AppError(404,"SUBSCRIPTION_REQUEST_NOT_FOUND");
   await lockOrganizationTx(tx,found.orgId);
   const approved=body.decision==="APPROVE";
   // The status condition makes a second click, or a second administrator, a no-op with 409.
   const [row]=await tx.update(subscriptionRequests).set({status:approved?"APPROVED":"REJECTED",
    reviewNote:body.note,reviewedBy:actor.id,reviewedAt:new Date()}).where(and(
     eq(subscriptionRequests.id,requestId),eq(subscriptionRequests.status,"PENDING"))).returning();
   if(!row)throw new AppError(409,"SUBSCRIPTION_REQUEST_NOT_PENDING");
   let currentPeriodEnd:Date|null=null;
   if(approved){
    const plan=row.plan as PaidPlanCode;
    const stored=await getStoredSubscription(row.organizationId,tx);
    if(stored&&stored.plan!=="FREE"&&stored.currentPeriodEnd===null)throw new AppError(409,"SUBSCRIPTION_HAS_NO_EXPIRY");
    currentPeriodEnd=nextPeriodEnd(stored,plan,row.billingInterval);
    const values={plan,currentPeriodEnd,source:"REQUEST" as const,updatedBy:actor.id,updatedAt:new Date()};
    await tx.insert(organizationSubscriptions).values({organizationId:row.organizationId,...values})
     .onConflictDoUpdate({target:organizationSubscriptions.organizationId,set:values});
   }
   await tx.insert(auditLogs).values({actorId:actor.id,organizationId:row.organizationId,
    action:approved?"SUBSCRIPTION_APPROVED":"SUBSCRIPTION_REJECTED",targetId:row.id,
    metadata:{plan:row.plan,interval:row.billingInterval,amountSatang:row.amountSatang,currentPeriodEnd}});
   await notifyOrganizationMembersTx(tx,row.organizationId,{eventKey:`SUBSCRIPTION:${row.id}`,kind:"SUBSCRIPTION",
    title:approved?"เปิดใช้แพ็กเกจแล้ว":"คำขออัปเกรดไม่ผ่านการตรวจ",
    body:approved?`แพ็กเกจ${PLANS[row.plan].name}พร้อมใช้งานแล้ว`:`เหตุผล: ${body.note}`});
   return {request:present(row),currentPeriodEnd};
  });
 });
 app.get("/v1/admin/subscriptions",async(req,reply)=>{
  requireAdmin(await requireActor(req));
  const {search}=z.object({search:z.string().trim().min(1).max(80).optional()}).strict().parse(req.query);
  reply.header("cache-control","private, no-store");
  const escaped=search?.replace(/[\\%_]/g,"\\$&");
  const rows=await db.select({id:organizations.id,name:organizations.name,plan:organizationSubscriptions.plan,
   currentPeriodEnd:organizationSubscriptions.currentPeriodEnd,
   properties:sql<number>`(${db.select({n:count()}).from(properties).where(eq(properties.organizationId,organizations.id))})`.mapWith(Number),
   rooms:sql<number>`(${db.select({n:count()}).from(rooms).where(eq(rooms.organizationId,organizations.id))})`.mapWith(Number)
  }).from(organizations).leftJoin(organizationSubscriptions,eq(organizationSubscriptions.organizationId,organizations.id))
   .where(escaped?ilike(organizations.name,`%${escaped}%`):undefined).orderBy(desc(organizations.createdAt)).limit(50);
  return rows.map(r=>({...r,plan:r.plan??"FREE",
   effective:effectivePlan(r.plan?{plan:r.plan,currentPeriodEnd:r.currentPeriodEnd}:undefined)}));
 });
 /** Direct grant: trials, compensation, corrections. Always with a reason in the audit log. */
 app.put("/v1/admin/organizations/:orgId/subscription",writeLimit,async req=>{
  const actor=await requireActor(req);requireAdmin(actor);
  const {orgId}=orgParams.parse(req.params);
  const body=z.object({plan:z.enum(PLAN_CODES),months:z.number().int().min(1).max(36).nullable(),
   reason:z.string().trim().min(8).max(300)}).strict().parse(req.body);
  return db.transaction(async tx=>{
   await requireOrg(actor,orgId);await lockOrganizationTx(tx,orgId);
   const before=await getStoredSubscription(orgId,tx);
   const currentPeriodEnd=body.plan==="FREE"||body.months===null?null:addMonths(new Date(),body.months);
   const values={plan:body.plan,currentPeriodEnd,source:"ADMIN" as const,updatedBy:actor.id,updatedAt:new Date()};
   await tx.insert(organizationSubscriptions).values({organizationId:orgId,...values})
    .onConflictDoUpdate({target:organizationSubscriptions.organizationId,set:values});
   await tx.insert(auditLogs).values({actorId:actor.id,organizationId:orgId,action:"SUBSCRIPTION_SET_BY_ADMIN",targetId:orgId,
    metadata:{fromPlan:before?.plan??"FREE",fromPeriodEnd:before?.currentPeriodEnd??null,plan:body.plan,currentPeriodEnd,reason:body.reason}});
   return {plan:body.plan,currentPeriodEnd};
  });
 });
}
