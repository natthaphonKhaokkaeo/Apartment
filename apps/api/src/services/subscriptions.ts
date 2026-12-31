import {and,count,eq,gte,ne,sql} from "drizzle-orm";
import {db} from "../db/client.js";
import {lineOutbox,memberships,organizations,organizationSubscriptions,properties,rooms,users} from "../db/schema.js";
import {AppError} from "../security.js";
import {effectivePlan,exceedsLimit,PLANS,type FeatureKey,type LimitKey,type PlanCode} from "./plans.js";

type Reader=Pick<typeof db,"select">;
const limitErrors:Record<LimitKey,string>={
 properties:"PLAN_LIMIT_PROPERTIES",rooms:"PLAN_LIMIT_ROOMS",
 members:"PLAN_LIMIT_MEMBERS",lineMessagesPerMonth:"PLAN_LIMIT_LINE_MESSAGES"
};
const featureErrors:Record<FeatureKey,string>={
 bulkBilling:"PLAN_FEATURE_BULK_BILLING",dataExport:"PLAN_FEATURE_DATA_EXPORT"
};
export async function getStoredSubscription(organizationId:string,client:Reader=db){
 const [row]=await client.select().from(organizationSubscriptions)
  .where(eq(organizationSubscriptions.organizationId,organizationId)).limit(1);
 return row;
}
export async function getEffectivePlan(organizationId:string,client:Reader=db){
 return effectivePlan(await getStoredSubscription(organizationId,client));
}
/** First day of the current month in Bangkok, as an instant. */
export function bangkokMonthStart(now=new Date()):Date{
 const local=new Date(now.getTime()+7*3_600_000);
 return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),1)-7*3_600_000);
}
export async function countUsage(organizationId:string,key:LimitKey,client:Reader=db):Promise<number>{
 const one=async(query:Promise<{n:number}[]>)=>(await query)[0]?.n??0;
 switch(key){
  case "properties":return one(client.select({n:count()}).from(properties).where(eq(properties.organizationId,organizationId)));
  case "rooms":return one(client.select({n:count()}).from(rooms).where(eq(rooms.organizationId,organizationId)));
  case "members":return one(client.select({n:count()}).from(memberships).where(and(
   eq(memberships.organizationId,organizationId),eq(memberships.status,"ACTIVE"),ne(memberships.role,"OWNER"))));
  case "lineMessagesPerMonth":return one(client.select({n:count()}).from(lineOutbox).where(and(
   eq(lineOutbox.organizationId,organizationId),gte(lineOutbox.createdAt,bangkokMonthStart()))));
 }
}
export async function getUsage(organizationId:string,client:Reader=db):Promise<Record<LimitKey,number>>{
 const [p,r,m,l]=await Promise.all([countUsage(organizationId,"properties",client),countUsage(organizationId,"rooms",client),
  countUsage(organizationId,"members",client),countUsage(organizationId,"lineMessagesPerMonth",client)]);
 return {properties:p,rooms:r,members:m,lineMessagesPerMonth:l};
}
/** Call inside the transaction that inserts. The organization row lock makes count-then-insert safe:
 * two simultaneous requests cannot both take the last free place. Existing data above a limit
 * (after a downgrade) is never locked or removed; only adding more is refused. */
export async function assertPlanLimitTx(tx:Reader,organizationId:string,key:LimitKey,adding=1){
 const [org]=await tx.select({id:organizations.id}).from(organizations)
  .where(and(eq(organizations.id,organizationId),eq(organizations.status,"ACTIVE"))).for("no key update");
 if(!org)throw new AppError(404,"ORGANIZATION_NOT_FOUND");
 const {plan}=await getEffectivePlan(organizationId,tx);
 if(exceedsLimit(plan,key,await countUsage(organizationId,key,tx),adding))throw new AppError(402,limitErrors[key]);
}
/** Without a lock: used for messages, where being over by one is harmless. */
export async function hasPlanCapacity(tx:Reader,organizationId:string,key:LimitKey){
 const {plan}=await getEffectivePlan(organizationId,tx);
 return !exceedsLimit(plan,key,await countUsage(organizationId,key,tx));
}
export async function assertPlanFeature(organizationId:string,feature:FeatureKey,client:Reader=db){
 const {plan}=await getEffectivePlan(organizationId,client);
 if(!PLANS[plan].features[feature])throw new AppError(402,featureErrors[feature]);
}
/** One free organization per owner; otherwise the free limits could be multiplied by adding accounts. */
export async function assertMayCreateOrganizationTx(tx:Reader,userId:string){
 await tx.select({id:users.id}).from(users).where(eq(users.id,userId)).for("no key update");
 const owned=await tx.select({plan:organizationSubscriptions.plan,currentPeriodEnd:organizationSubscriptions.currentPeriodEnd})
  .from(memberships).innerJoin(organizations,eq(organizations.id,memberships.organizationId))
  .leftJoin(organizationSubscriptions,eq(organizationSubscriptions.organizationId,memberships.organizationId))
  .where(and(eq(memberships.userId,userId),eq(memberships.role,"OWNER"),
   eq(memberships.status,"ACTIVE"),eq(organizations.status,"ACTIVE")));
 const free=owned.filter(o=>effectivePlan(o.plan?{plan:o.plan as PlanCode,currentPeriodEnd:o.currentPeriodEnd}:undefined).plan==="FREE");
 if(free.length)throw new AppError(402,"PLAN_LIMIT_ORGANIZATIONS");
}
/** Serializes plan changes for one organization. */
export async function lockOrganizationTx(tx:Pick<typeof db,"execute">,organizationId:string){
 await tx.execute(sql`select id from organizations where id=${organizationId} for no key update`);
}
