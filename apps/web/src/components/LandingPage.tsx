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
 {icon:Smartphone,title:"ผู้เช่าเปิดบิลในมือถือ",text:"เห็นรายละเอียดบิลและ QR พร้อมเพย์ตามยอดจริง ไม่ต้องลงแอปเพิ่ม"},
 {icon:FileCheck2,title:"ตรวจสลิปแล้วปิดยอด",text:"สลิปผูกกับบิลแต่ละใบ อนุมัติแล้วยอดค้างลดให้ทันที"}
];
const questions=[
 ["แพ็กเกจฟรีใช้ได้นานแค่ไหน","ไม่มีวันหมดอายุ ใช้ได้ตลอดภายในจำนวนห้องและหอพักที่กำหนด"],
 ["ถ้าแพ็กเกจหมดอายุ ข้อมูลจะหายไหม","ไม่หาย ห้อง สัญญา และบิลเดิมยังเปิดดูและออกบิลรายห้องต่อได้ จะเพิ่มห้องหรือสมาชิกเกินลิมิตของแพ็กเกจฟรีไม่ได้จนกว่าจะต่ออายุ"],
 ["ผู้เช่าต้องเสียเงินไหม","ไม่ต้อง ผู้เช่าเข้าดูบิล แจ้งชำระ และแจ้งซ่อมได้ฟรี"],
 ["ระบบรับเงินค่าเช่าแทนหรือเปล่า","ไม่รับแทน ผู้เช่าโอนเข้าบัญชีของคุณโดยตรง ระบบช่วยสร้าง QR และเก็บหลักฐานให้ตรวจ"]
];
export function LandingPage({config,busy,error,onLogin,section}:{config:PublicConfig|null;busy:boolean;error:string;onLogin:()=>void;section:string|null}){
 const [interval,setInterval]=useState<"MONTHLY"|"YEARLY">("MONTHLY");
 const free=config?.plans.find(p=>p.code==="FREE");
 const google=!!config?.googleLogin,line=!!(config?.liffId||import.meta.env.VITE_LIFF_ID);
 const closed=config!==null&&!google&&!line,agent=navigator.userAgent;
 const query=section?"?section="+section:"";
 // Google refuses to sign in inside chat and social apps. LINE opens the phone's browser when asked; the others need the person's help.
 const inLine=/\bLine\//i.test(agent),inOther=/FBAN|FBAV|Instagram|musical_ly|TikTok|; wv\)/i.test(agent)&&!inLine;
 return <div className="landing">
  <header className="landing-bar"><a className="landing-brand" href="#start"><Building2 size={24} aria-hidden/> ApartMe</a>
   <div><a href="#how">วิธีใช้งาน</a>{config&&<a href="#pricing">ราคา</a>}</div></header>
  <main>
   <section className="landing-hero" id="start">
    <div>
     <h1>หอพักของคุณ จัดการง่ายในที่เดียว</h1>
     <p>จดน้ำไฟ ออกบิล รับสลิป และแจ้งซ่อม ครบจบในเว็บเดียวที่คุณและผู้เช่าเปิดได้จากมือถือ</p>
     {error&&<div className="notice danger" role="alert">{error}</div>}
     <div className="login-options">
      {google&&<a className="btn google large" href={inLine?"/?"+(section?"section="+section+"&":"")+"openExternalBrowser=1":"/v1/auth/google/start"+query}><GoogleMark/>{inLine?"เปิดในเบราว์เซอร์เพื่อเข้าสู่ระบบ":"เข้าสู่ระบบด้วย Google"}</a>}
      {(line||!google)&&<button type="button" className="btn primary large" disabled={busy||closed} onClick={onLogin}>{busy?"กำลังเชื่อมต่อ...":"เข้าสู่ระบบด้วย LINE"}</button>}
     </div>
     {google&&inOther&&<p className="notice">Google ไม่ให้เข้าสู่ระบบในแอปนี้ กดเมนูของแอปแล้วเลือก "เปิดในเบราว์เซอร์"</p>}
     <small>{closed?"กำลังเตรียมเปิดให้เข้าสู่ระบบ โปรดกลับมาอีกครั้ง":
      free?`เริ่มฟรี ${free.limits.rooms} ห้อง ไม่ต้องใช้บัตรเครดิต`:"ใช้บัญชีที่มีอยู่แล้ว ไม่ต้องตั้งรหัสผ่านใหม่"}</small>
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
    <PlanCards plans={config.plans} interval={interval} onInterval={setInterval} lineMessaging={config.lineMessaging}/></section>}
   <section className="landing-section faq"><h2>คำถามก่อนเริ่มใช้</h2>
    {questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
  </main>
  <footer className="landing-footer">ApartMe ระบบจัดการหอพัก{config?.supportContact&&<> ติดต่อ {config.supportContact}</>}</footer>
 </div>;
}
function GoogleMark(){return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
 <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
 <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
 <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19z"/>
 <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;}
