export type PlanCode="FREE"|"PRO"|"BUSINESS";
export type LimitKey="properties"|"rooms"|"members"|"lineMessagesPerMonth";
export type Plan={code:PlanCode;name:string;tagline:string;monthlySatang:number;yearlySatang:number;
 limits:Record<LimitKey,number>;features:{bulkBilling:boolean;dataExport:boolean}};
export type PublicConfig={liffId:string|null;supportContact:string|null;plans:Plan[]};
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
