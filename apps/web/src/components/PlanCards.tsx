import type React from "react";
import {Check,Minus} from "lucide-react";
import {limitKeys,limitLabels,wholeBaht,type Plan} from "../plan.js";

/** Plan comparison shared by the public page and the console, so both always show the same offer. */
export function PlanCards({plans,interval,onInterval,current,action,lineMessaging=false}:{
 plans:Plan[];interval:"MONTHLY"|"YEARLY";onInterval:(v:"MONTHLY"|"YEARLY")=>void;
 /** LINE messages are only advertised while the service really sends them. */
 lineMessaging?:boolean;current?:string;action?:(plan:Plan)=>React.ReactNode;
}){
 return <>
  <div className="interval-switch" role="group" aria-label="รอบชำระค่าแพ็กเกจ">
   <button type="button" aria-pressed={interval==="MONTHLY"} onClick={()=>onInterval("MONTHLY")}>รายเดือน</button>
   <button type="button" aria-pressed={interval==="YEARLY"} onClick={()=>onInterval("YEARLY")}>รายปี จ่าย 10 เดือน ใช้ 12</button>
  </div>
  <div className="plan-grid">{plans.map(plan=>{
   const price=interval==="YEARLY"?plan.yearlySatang:plan.monthlySatang;
   return <article key={plan.code} className={"plan-card"+(plan.code===current?" is-current":"")} aria-label={"แพ็กเกจ"+plan.name}>
    <header><h3>{plan.name}</h3>{plan.code===current&&<span className="pill vacant">ใช้อยู่</span>}</header>
    <p>{plan.tagline}</p>
    <div className="plan-price"><strong>{price===0?"0":wholeBaht(price)}</strong><span>บาท{price===0?" ตลอดไป":interval==="YEARLY"?" / ปี":" / เดือน"}</span></div>
    <ul>
     {limitKeys.filter(key=>lineMessaging||key!=="lineMessagesPerMonth").map(key=><li key={key}><Check size={17} aria-hidden/><span>{limitLabels[key].label} <b>{plan.limits[key].toLocaleString("th-TH")}</b> {limitLabels[key].unit}</span></li>)}
     <Feature on={plan.features.bulkBilling}>ออกบิลหลายห้องพร้อมกัน</Feature>
     <Feature on={plan.features.dataExport}>ส่งออกยอดลูกหนี้เป็น CSV</Feature>
    </ul>
    {action&&<div className="plan-action">{action(plan)}</div>}
   </article>;
  })}</div>
 </>;
}
function Feature({on,children}:{on:boolean;children:React.ReactNode}){
 return <li className={on?undefined:"is-off"}>{on?<Check size={17} aria-hidden/>:<Minus size={17} aria-hidden/>}<span>{children}{!on&&<span className="sr-only"> (ไม่มีในแพ็กเกจนี้)</span>}</span></li>;
}
