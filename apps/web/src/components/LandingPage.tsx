import {useState} from "react";
import {Building2,Gauge,ReceiptText,Smartphone,FileCheck2} from "lucide-react";
import {PlanCards} from "./PlanCards.js";
import type {PublicConfig} from "../plan.js";

// An example month, not real data: which rooms have paid, are waiting, or are empty.
const building:{floor:number;rooms:("paid"|"due"|"free")[]}[]=[
 {floor:4,rooms:["paid","paid","due","paid","free"]},{floor:3,rooms:["paid","due","paid","paid","paid"]},
 {floor:2,rooms:["paid","paid","paid","free","due"]},{floor:1,rooms:["paid","paid","due","paid","paid"]}
];
const steps=[
 {icon:Gauge,title:"จดมิเตอร์",text:"เจ้าของหรือพนักงานจดเลขน้ำไฟจากมือถือ แนบรูปเป็นหลักฐานได้"},
 {icon:ReceiptText,title:"ตรวจยอดแล้วออกบิล",text:"ระบบคิดค่าเช่า น้ำ ไฟ ให้เห็นทุกบรรทัดก่อนยืนยัน และกันการออกบิลซ้ำรอบ"},
 {icon:Smartphone,title:"ผู้เช่าเปิดบิลใน LINE",text:"เห็นรายละเอียดบิลและ QR พร้อมเพย์ตามยอดจริง ไม่ต้องลงแอปเพิ่ม"},
 {icon:FileCheck2,title:"ตรวจสลิปแล้วปิดยอด",text:"สลิปผูกกับบิลแต่ละใบ อนุมัติแล้วยอดค้างลดให้ทันที"}
];
const questions=[
 ["แพ็กเกจฟรีใช้ได้นานแค่ไหน","ไม่มีวันหมดอายุ ใช้ได้ตลอดภายในจำนวนห้องและหอพักที่กำหนด"],
 ["ถ้าแพ็กเกจหมดอายุ ข้อมูลจะหายไหม","ไม่หาย ห้อง สัญญา และบิลเดิมยังเปิดดูและออกบิลรายห้องต่อได้ จะเพิ่มห้องหรือสมาชิกเกินลิมิตของแพ็กเกจฟรีไม่ได้จนกว่าจะต่ออายุ"],
 ["ผู้เช่าต้องเสียเงินไหม","ไม่ต้อง ผู้เช่าเข้าดูบิล แจ้งชำระ และแจ้งซ่อมผ่าน LINE ได้ฟรี"],
 ["ระบบรับเงินค่าเช่าแทนหรือเปล่า","ไม่รับแทน ผู้เช่าโอนเข้าบัญชีของคุณโดยตรง ระบบช่วยสร้าง QR และเก็บหลักฐานให้ตรวจ"]
];
export function LandingPage({config,busy,error,onLogin}:{config:PublicConfig|null;busy:boolean;error:string;onLogin:()=>void}){
 const [interval,setInterval]=useState<"MONTHLY"|"YEARLY">("MONTHLY");
 const free=config?.plans.find(p=>p.code==="FREE");
 const closed=config!==null&&!config.liffId&&!import.meta.env.VITE_LIFF_ID;
 return <div className="landing">
  <header className="landing-bar"><a className="landing-brand" href="#start"><Building2 size={24} aria-hidden/> ApartMe</a>
   <div><a href="#how">วิธีใช้งาน</a>{config&&<a href="#pricing">ราคา</a>}</div></header>
  <main>
   <section className="landing-hero" id="start">
    <div>
     <h1>หอพักของคุณ จัดการง่ายในที่เดียว</h1>
     <p>จดน้ำไฟ ออกบิล รับสลิป และแจ้งซ่อม ครบจบในเว็บเดียวที่คุณและผู้เช่าเปิดได้จาก LINE</p>
     {error&&<div className="notice danger" role="alert">{error}</div>}
     <button type="button" className="btn primary large" disabled={busy||closed} onClick={onLogin}>{busy?"กำลังเชื่อมต่อ...":"เข้าสู่ระบบด้วย LINE"}</button>
     <small>{closed?"กำลังเตรียมเปิดให้เข้าสู่ระบบ โปรดกลับมาอีกครั้ง":
      free?`เริ่มฟรี ${free.limits.rooms} ห้อง ไม่ต้องใช้บัตรเครดิต`:"ใช้บัญชี LINE ที่มีอยู่แล้ว ไม่ต้องตั้งรหัสผ่านใหม่"}</small>
    </div>
    <figure className="facade">
     <div role="img" aria-label="ตัวอย่างผังหอพัก แสดงห้องที่ชำระแล้ว ห้องที่รอชำระ และห้องว่าง">
      {building.map(({floor,rooms})=><div className="facade-floor" key={floor}><span>ชั้น {floor}</span>
       {rooms.map((state,i)=><i key={i} className={state} style={{animationDelay:`${(4-floor)*90+i*55}ms`}}>{floor}0{i+1}</i>)}</div>)}
     </div>
     <figcaption><span className="key paid">ชำระแล้ว</span><span className="key due">รอชำระ</span><span className="key free">ห้องว่าง</span></figcaption>
    </figure>
   </section>
   <section className="landing-section" id="how"><h2>หนึ่งรอบบิล ทำสี่อย่าง</h2>
    <ol className="cycle">{steps.map(({icon:Icon,title,text})=><li key={title}><Icon size={22} aria-hidden/><h3>{title}</h3><p>{text}</p></li>)}</ol>
   </section>
   {config&&<section className="landing-section" id="pricing"><h2>เริ่มฟรี จ่ายเมื่อหอโตขึ้น</h2>
    <PlanCards plans={config.plans} interval={interval} onInterval={setInterval}/></section>}
   <section className="landing-section faq"><h2>คำถามก่อนเริ่มใช้</h2>
    {questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
  </main>
  <footer className="landing-footer">ApartMe ระบบจัดการหอพัก{config?.supportContact&&<> ติดต่อ {config.supportContact}</>}</footer>
 </div>;
}
