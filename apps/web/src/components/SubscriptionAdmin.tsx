import {useCallback,useEffect,useState} from "react";
import {planNames,thaiDate,wholeBaht,type PlanCode,type SubscriptionRequest} from "../plan.js";

type Api=<T>(path:string,options?:RequestInit)=>Promise<T>;
type Pending=SubscriptionRequest&{organizationId:string;organizationName:string;requesterName:string};
type Org={id:string;name:string;plan:PlanCode;currentPeriodEnd:string|null;properties:number;rooms:number;effective:{plan:PlanCode;state:string}};
export function SubscriptionAdmin({api}:{api:Api}){
 const [pending,setPending]=useState<Pending[]>([]),[orgs,setOrgs]=useState<Org[]>([]),[search,setSearch]=useState("");
 const [query,setQuery]=useState(""),[editing,setEditing]=useState<Org|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const [p,o]=await Promise.all([api<Pending[]>("/admin/subscriptions/requests"),
   api<Org[]>("/admin/subscriptions"+(query?"?search="+encodeURIComponent(query):""))]);
  setPending(p);setOrgs(o);
 },[api,query]);
 useEffect(()=>{void load().catch(e=>setError((e as Error).message));},[load]);
 async function act(task:()=>Promise<unknown>,done:string){
  setBusy(true);setError("");setNotice("");
  try{await task();setNotice(done);setEditing(null);}catch(e){setError((e as Error).message);}
  finally{await load().catch(()=>{});setBusy(false);}
 }
 const decide=(r:Pending,decision:"APPROVE"|"REJECT",note:string)=>act(()=>api(`/admin/subscriptions/requests/${r.id}/decision`,
  {method:"POST",body:JSON.stringify({decision,note})}),decision==="APPROVE"?"เปิดใช้แพ็กเกจแล้ว":"ปฏิเสธคำขอแล้ว");
 return <section className="panel" aria-label="จัดการแพ็กเกจลูกค้า"><div className="panel-head"><div><h2>แพ็กเกจลูกค้า</h2>
  <p>ตรวจยอดเงินเข้าบัญชีจริงก่อนเปิดใช้ ระบบไม่ได้ตรวจกับธนาคารให้</p></div></div>
  {error&&<div className="notice danger" role="alert">{error}</div>}{notice&&<div className="notice success" role="status">{notice}</div>}
  <h3 className="section-subtitle">คำขอที่รอตรวจ</h3>
  {pending.length===0?<p className="empty">ไม่มีคำขอค้างอยู่</p>:<div className="claim-list">{pending.map(r=><article className="claim-item" key={r.id}>
   <div className="claim-heading"><div><b>{r.organizationName}</b><small>ขอโดย {r.requesterName} เมื่อ {thaiDate(r.createdAt)}</small></div><b>฿{wholeBaht(r.amountSatang)}</b></div>
   <div className="rate-row"><span>แพ็กเกจ</span><b>{planNames[r.plan]} {r.interval==="YEARLY"?"รายปี":"รายเดือน"}</b></div>
   <div className="rate-row"><span>เลขอ้างอิงบนสลิป</span><b>{r.transferReference??"ยังไม่ส่ง"}</b></div>
   <div className="actions"><button className="btn primary" disabled={busy} onClick={()=>{if(window.confirm(`พบยอดโอน ${wholeBaht(r.amountSatang)} บาทจาก ${r.organizationName} แล้ว และต้องการเปิดใช้แพ็กเกจ?`))void decide(r,"APPROVE","ตรวจพบยอดโอนแล้ว");}}>พบยอดโอน เปิดใช้</button>
    <button className="btn outline" disabled={busy} onClick={()=>{const note=window.prompt("เหตุผลที่จะแจ้งลูกค้า (อย่างน้อย 4 ตัวอักษร)")?.trim();if(note)void decide(r,"REJECT",note);}}>ปฏิเสธ</button></div>
  </article>)}</div>}
  <h3 className="section-subtitle">ลูกค้าทั้งหมด</h3>
  <form className="inline-form" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}><label className="field"><span>ค้นหาชื่อลูกค้า</span><input value={search} maxLength={80} onChange={e=>setSearch(e.target.value)}/></label><button className="btn outline">ค้นหา</button></form>
  <div className="table-scroll"><table className="cards"><thead><tr><th>ลูกค้า</th><th>แพ็กเกจ</th><th>ใช้ได้ถึง</th><th>หอพัก / ห้อง</th><th></th></tr></thead><tbody>
   {orgs.map(o=><tr key={o.id}><td data-label="ลูกค้า">{o.name}</td><td data-label="แพ็กเกจ">{planNames[o.plan]}{o.effective.state==="EXPIRED"?" (หมดอายุ)":o.effective.state==="GRACE"?" (ช่วงผ่อนผัน)":""}</td>
    <td data-label="ใช้ได้ถึง">{o.currentPeriodEnd?thaiDate(o.currentPeriodEnd):"ไม่มีกำหนด"}</td><td data-label="หอพัก / ห้อง">{o.properties} / {o.rooms}</td>
    <td><button type="button" className="btn quiet" onClick={()=>setEditing(o)}>เปลี่ยนแพ็กเกจ</button></td></tr>)}</tbody></table>{orgs.length===0&&<p className="empty">ไม่พบลูกค้า</p>}</div>
  {editing&&<form className="form boxed" key={editing.id} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),months=String(f.get("months"));
    void act(()=>api(`/admin/organizations/${editing.id}/subscription`,{method:"PUT",body:JSON.stringify({plan:f.get("plan"),months:months===""?null:Number(months),reason:f.get("reason")})}),"บันทึกแพ็กเกจแล้ว");}}>
   <h3>เปลี่ยนแพ็กเกจของ {editing.name}</h3><div className="cols3">
   <label className="field"><span>แพ็กเกจใหม่</span><select name="plan" defaultValue={editing.plan}>{(Object.keys(planNames) as PlanCode[]).map(c=><option key={c} value={c}>{planNames[c]}</option>)}</select></label>
   <label className="field"><span>จำนวนเดือน (เว้นว่าง = ไม่หมดอายุ)</span><input name="months" type="number" min={1} max={36} defaultValue={1}/></label>
   <label className="field"><span>เหตุผล</span><input name="reason" required minLength={8} maxLength={300}/></label></div>
   <div className="actions"><button className="btn primary" disabled={busy}>บันทึกแพ็กเกจ</button><button type="button" className="btn quiet" onClick={()=>setEditing(null)}>ปิด</button></div></form>}
 </section>;
}
