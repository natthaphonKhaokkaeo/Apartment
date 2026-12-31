export type PlanCode="FREE"|"PRO"|"BUSINESS";
export type LimitKey="properties"|"rooms"|"members"|"lineMessagesPerMonth";
export type Plan={code:PlanCode;name:string;tagline:string;monthlySatang:number;yearlySatang:number;
 limits:Record<LimitKey,number>;features:{bulkBilling:boolean;dataExport:boolean}};
export type PublicConfig={liffId:string|null;googleLogin?:boolean;lineMessaging?:boolean;supportContact:string|null;plans:Plan[]};
export type SubscriptionRequest={id:string;plan:PlanCode;interval:"MONTHLY"|"YEARLY";amountSatang:number;
 status:"PENDING"|"APPROVED"|"REJECTED"|"CANCELLED";transferReference:string|null;reviewNote:string|null;
 createdAt:string;reviewedAt:string|null};
export type Subscription={plan:Plan;state:"FREE"|"ACTIVE"|"GRACE"|"EXPIRED";subscribedPlan:PlanCode;
 currentPeriodEnd:string|null;usage:Record<LimitKey,number>;canManage:boolean;
 pendingRequest:SubscriptionRequest|null;payment:{accountName:string;promptPayPayload:string}|null;
 history:SubscriptionRequest[]};
export const limitLabels:Record<LimitKey,{label:string;unit:string}>={
 properties:{label:"หอพัก",unit:"แห่ง"},rooms:{label:"ห้องพัก",unit:"ห้อง"},
 members:{label:"ผู้จัดการและพนักงาน",unit:"คน"},lineMessagesPerMonth:{label:"ข้อความ LINE ต่อเดือน",unit:"ข้อความ"}
};
export const limitKeys=Object.keys(limitLabels) as LimitKey[];
export const planNames:Record<PlanCode,string>={FREE:"ฟรี",PRO:"โปร",BUSINESS:"ธุรกิจ"};
/** Whole baht without decimals, because plan prices are round numbers. */
export const wholeBaht=(satang:number)=>(satang/100).toLocaleString("th-TH",{maximumFractionDigits:2});
export const thaiDate=(iso:string)=>new Date(iso).toLocaleDateString("th-TH",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Bangkok"});
/** A calendar day such as 2026-12-05, shown the Thai way without shifting it through time zones. */
export const thaiDay=(day:string)=>new Date(day+"T00:00:00Z").toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"2-digit",timeZone:"UTC"});
/** Billing periods end before `end`; people read the last day that counts. */
export const thaiPeriod=(start:string,end:string)=>thaiDay(start)+" – "+thaiDay(new Date(Date.parse(end+"T00:00:00Z")-86400000).toISOString().slice(0,10));
