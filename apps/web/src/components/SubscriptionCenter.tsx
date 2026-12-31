import {useEffect,useState} from "react";
import {limitKeys,limitLabels,planNames,thaiDate,wholeBaht,type Plan,type Subscription} from "../plan.js";
import {PlanCards} from "./PlanCards.js";

type Post=<T>(path:string,body:unknown)=>Promise<T>;
const statusText={PENDING:"รอตรวจ",APPROVED:"เปิดใช้แล้ว",REJECTED:"ไม่ผ่าน",CANCELLED:"ยกเลิก"};
export function UsageMeter({label,used,limit,unit}:{label:string;used:number;limit:number;unit:string}){
 const full=used>=limit,near=!full&&used>=limit*.8;
 return <div className="usage"><div><span>{label}</span><b>{used.toLocaleString("th-TH")} / {limit.toLocaleString("th-TH")} {unit}</b></div>
  <meter aria-label={label} className={full?"full":near?"near":undefined} min={0} max={limit} value={Math.min(used,limit)}/>
  {full&&<small>{used>limit?"เกินลิมิต ข้อมูลเดิมยังใช้ได้ แต่เพิ่มใหม่ไม่ได้":"เต็มแล้ว อัปเกรดเพื่อเพิ่ม"}</small>}</div>;
}
function PaymentQR({payload,amountSatang,accountName}:{payload:string;amountSatang:number;accountName:string}){
 const [src,setSrc]=useState(""),[failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;setSrc("");setFailed(false);
  void import("qrcode").then(q=>q.toDataURL(payload,{errorCorrectionLevel:"M",width:320,margin:4}))
   .then(v=>{if(live)setSrc(v);}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};},[payload]);
 return <div className="promptpay-panel">
  {src&&<img className="promptpay-image" src={src} width="260" height="260" alt={`QR พร้อมเพย์ ค่าแพ็กเกจ ${wholeBaht(amountSatang)} บาท`}/>}
  {failed&&<p className="notice danger" role="alert">สร้าง QR ไม่สำเร็จ โหลดหน้านี้ใหม่แล้วลองอีกครั้ง</p>}
  <div className="promptpay-details"><span>ยอดโอน</span><strong>฿{wholeBaht(amountSatang)}</strong>{accountName&&<><span>ชื่อบัญชี</span><b>{accountName}</b></>}</div>
  <small>ตรวจชื่อผู้รับในแอปธนาคารก่อนยืนยันทุกครั้ง</small></div>;
}
export function SubscriptionCenter({orgId,data,plans,supportContact,post,reload}:{
 orgId:string;data:Subscription|null;plans:Plan[];supportContact:string|null;post:Post;reload:()=>Promise<void>;
}){
 const [interval,setInterval]=useState<"MONTHLY"|"YEARLY">("MONTHLY"),[reference,setReference]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const base="/organizations/"+orgId+"/subscription/requests";
 async function act(task:()=>Promise<unknown>,done:string){
  setBusy(true);setError("");setNotice("");
  try{await task();setNotice(done);}catch(e){setError((e as Error).message);}
  finally{await reload().catch(()=>{});setBusy(false);}
 }
 if(!data)return <section className="panel"><p role="status">กำลังโหลดข้อมูลแพ็กเกจ…</p></section>;
 const pending=data.pendingRequest,end=data.currentPeriodEnd;
 const permanent=data.subscribedPlan!=="FREE"&&end===null;
 return <>
  {error&&<div className="notice danger" role="alert">{error}</div>}{notice&&<div className="notice success" role="status">{notice}</div>}
  <section className="panel" aria-label="แพ็กเกจปัจจุบัน"><div className="panel-head"><div><h2>แพ็กเกจ{data.plan.name}</h2>
   <p>{data.state==="ACTIVE"&&(end?`ใช้ได้ถึง ${thaiDate(end)}`:"ไม่มีวันหมดอายุ")}
    {data.state==="FREE"&&"ใช้ฟรี ไม่มีวันหมดอายุ"}
    {data.state==="GRACE"&&end&&`ครบกำหนดเมื่อ ${thaiDate(end)} ยังใช้ได้อีกไม่เกิน 3 วัน กรุณาต่ออายุ`}
    {data.state==="EXPIRED"&&end&&`แพ็กเกจ${planNames[data.subscribedPlan]}หมดอายุเมื่อ ${thaiDate(end)} ตอนนี้ใช้ลิมิตของแพ็กเกจฟรี`}</p></div></div>
   <div className="usage-grid">{limitKeys.map(key=><UsageMeter key={key} {...limitLabels[key]} used={data.usage[key]} limit={data.plan.limits[key]}/>)}</div>
  </section>
  {pending&&<section className="panel" aria-label="คำขออัปเกรดที่รอตรวจ"><div className="panel-head"><div>
   <h2>คำขอแพ็กเกจ{planNames[pending.plan]} {pending.interval==="YEARLY"?"รายปี":"รายเดือน"}</h2>
   <p>ผู้ดูแลจะเปิดใช้แพ็กเกจหลังตรวจพบยอดโอน ฿{wholeBaht(pending.amountSatang)}</p></div><span className="pill occupied">รอตรวจ</span></div>
   {data.canManage&&<>
    {data.payment?<PaymentQR payload={data.payment.promptPayPayload} accountName={data.payment.accountName} amountSatang={pending.amountSatang}/>:
     <p className="hint">ยังไม่ต้องโอนเงิน ผู้ดูแลจะแจ้งช่องทางชำระให้{supportContact?` หรือสอบถามที่ ${supportContact}`:""}</p>}
    {data.payment&&(pending.transferReference?<p className="hint">ส่งเลขอ้างอิง {pending.transferReference} แล้ว ไม่ต้องโอนซ้ำ</p>:
     <form className="inline-form" onSubmit={e=>{e.preventDefault();void act(()=>post(`${base}/${pending.id}/transfer`,{transferReference:reference}),"ส่งเลขอ้างอิงแล้ว รอผู้ดูแลตรวจยอด");}}>
      <label className="field"><span>เลขอ้างอิงบนสลิป</span><input required minLength={6} maxLength={60} pattern="[A-Za-z0-9\-]+" value={reference} onChange={e=>setReference(e.target.value.trim())}/></label>
      <button className="btn primary" disabled={busy}>ส่งเลขอ้างอิง</button></form>)}
    <button type="button" className="btn quiet" disabled={busy} onClick={()=>{if(window.confirm("ยกเลิกคำขอนี้? หากโอนเงินแล้วอย่ายกเลิก ให้รอผู้ดูแลตรวจ"))void act(()=>post(`${base}/${pending.id}/cancel`,{}),"ยกเลิกคำขอแล้ว");}}>ยกเลิกคำขอ</button>
   </>}
  </section>}
  {plans.length>0&&<section className="panel" aria-label="เลือกแพ็กเกจ"><div className="panel-head"><div><h2>{data.state==="FREE"?"อัปเกรดแพ็กเกจ":"ต่ออายุหรือเปลี่ยนแพ็กเกจ"}</h2>
   <p>เมื่อเปลี่ยนแพ็กเกจ วันที่เหลือจะถูกคิดเป็นมูลค่าและรวมเข้าแพ็กเกจใหม่ให้</p></div></div>
   <PlanCards plans={plans} interval={interval} onInterval={setInterval} current={data.plan.code} action={plan=>plan.code==="FREE"?null:
    data.canManage&&!permanent?<button type="button" className="btn primary" disabled={busy||!!pending} onClick={()=>void act(()=>post(base,{plan:plan.code,interval}),"ส่งคำขอแล้ว ทำตามขั้นตอนชำระเงินด้านบน")}>
     {plan.code===data.subscribedPlan?`ต่ออายุแพ็กเกจ${plan.name}`:`เลือกแพ็กเกจ${plan.name}`}</button>:null}/>
   {!data.canManage&&<p className="hint">เฉพาะเจ้าของบัญชีเท่านั้นที่ขออัปเกรดได้</p>}
  </section>}
  {data.history.length>0&&<section className="panel"><div className="panel-head"><h2>ประวัติแพ็กเกจ</h2></div>
   <div className="table-scroll"><table className="cards"><thead><tr><th>วันที่ขอ</th><th>แพ็กเกจ</th><th>ยอด</th><th>ผล</th></tr></thead><tbody>
    {data.history.map(r=><tr key={r.id}><td data-label="วันที่ขอ">{thaiDate(r.createdAt)}</td><td data-label="แพ็กเกจ">{planNames[r.plan]} {r.interval==="YEARLY"?"รายปี":"รายเดือน"}</td>
     <td data-label="ยอด">฿{wholeBaht(r.amountSatang)}</td><td data-label="ผล">{statusText[r.status]}{r.status==="REJECTED"&&r.reviewNote?`: ${r.reviewNote}`:""}</td></tr>)}</tbody></table></div></section>}
 </>;
}
