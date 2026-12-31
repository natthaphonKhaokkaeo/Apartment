/** Single source of truth for what each plan allows. Pure: no database, no configuration. */
export const PLAN_CODES=["FREE","PRO","BUSINESS"] as const;
export type PlanCode=typeof PLAN_CODES[number];
export type PaidPlanCode=Exclude<PlanCode,"FREE">;
export type BillingInterval="MONTHLY"|"YEARLY";
export type LimitKey="properties"|"rooms"|"members"|"lineMessagesPerMonth";
export type FeatureKey="bulkBilling"|"dataExport";
export type Plan={
 code:PlanCode;name:string;tagline:string;
 monthlySatang:number;yearlySatang:number;
 limits:Record<LimitKey,number>;features:Record<FeatureKey,boolean>;
};
export const PLANS:Record<PlanCode,Plan>={
 FREE:{code:"FREE",name:"ฟรี",tagline:"สำหรับหอขนาดเล็กหรือทดลองใช้",
  monthlySatang:0,yearlySatang:0,
  limits:{properties:1,rooms:10,members:1,lineMessagesPerMonth:30},
  features:{bulkBilling:false,dataExport:false}},
 PRO:{code:"PRO",name:"โปร",tagline:"สำหรับหอที่ออกบิลทุกเดือน",
  monthlySatang:29900,yearlySatang:299000,
  limits:{properties:3,rooms:60,members:5,lineMessagesPerMonth:500},
  features:{bulkBilling:true,dataExport:true}},
 BUSINESS:{code:"BUSINESS",name:"ธุรกิจ",tagline:"สำหรับเจ้าของหลายอาคาร",
  monthlySatang:79900,yearlySatang:799000,
  limits:{properties:15,rooms:500,members:30,lineMessagesPerMonth:3000},
  features:{bulkBilling:true,dataExport:true}}
};
/** Late payers keep their plan for a few days so a monthly billing run is not interrupted. */
export const GRACE_DAYS=3;
const DAY=86_400_000;

export type StoredSubscription={plan:PlanCode;currentPeriodEnd:Date|null};
export type SubscriptionState="FREE"|"ACTIVE"|"GRACE"|"EXPIRED";
/** Expiry is decided when read, so no scheduled job can fail and leave a paid plan open. */
export function effectivePlan(stored:StoredSubscription|undefined,now=new Date()):{plan:PlanCode;state:SubscriptionState}{
 if(!stored||stored.plan==="FREE")return {plan:"FREE",state:"FREE"};
 if(stored.currentPeriodEnd===null)return {plan:stored.plan,state:"ACTIVE"};
 const overdue=now.getTime()-stored.currentPeriodEnd.getTime();
 if(overdue<=0)return {plan:stored.plan,state:"ACTIVE"};
 if(overdue<=GRACE_DAYS*DAY)return {plan:stored.plan,state:"GRACE"};
 return {plan:"FREE",state:"EXPIRED"};
}
export function planPrice(plan:PaidPlanCode,interval:BillingInterval):number{
 return interval==="YEARLY"?PLANS[plan].yearlySatang:PLANS[plan].monthlySatang;
}
/** Calendar months; 31 January + 1 month is the last day of February. */
export function addMonths(from:Date,months:number):Date{
 const d=new Date(from),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,last));return d;
}
/** Renewal extends the paid period. Changing plan carries the unused days over at their price ratio. */
export function nextPeriodEnd(current:StoredSubscription|undefined,plan:PaidPlanCode,interval:BillingInterval,now=new Date()):Date{
 const months=interval==="YEARLY"?12:1;
 const remaining=current?.currentPeriodEnd?current.currentPeriodEnd.getTime()-now.getTime():0;
 if(!current||current.plan==="FREE"||remaining<=0)return addMonths(now,months);
 if(current.plan===plan)return addMonths(current.currentPeriodEnd!,months);
 const carried=remaining*PLANS[current.plan].monthlySatang/PLANS[plan].monthlySatang;
 return new Date(addMonths(now,months).getTime()+Math.floor(carried));
}
export function exceedsLimit(plan:PlanCode,key:LimitKey,used:number,adding=1):boolean{
 return used+adding>PLANS[plan].limits[key];
}
