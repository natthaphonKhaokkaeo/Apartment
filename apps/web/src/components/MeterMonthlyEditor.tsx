import {useCallback,useEffect,useMemo,useState} from "react";
import {ChevronLeft,ChevronRight,Droplets,Gauge,RefreshCw,Zap} from "lucide-react";
import {meterPeriodsStartingInMonth,type Cadence} from "@apartment/domain";

import {thaiPeriod} from "../plan.js";
type Room={id:string;number:string;status:string};
type Reading={id:string;roomId:string;kind:"WATER"|"ELECTRIC";readAt:string;value:string;createdAt:string};
type Props={propertyId:string;rooms:Room[];cadence:string;rollingAnchor?:string|null;api:<T>(path:string,options?:RequestInit)=>Promise<T>;
 post:<T>(path:string,body:unknown,headers?:HeadersInit)=>Promise<T>;onSaved:()=>void};
const currentMonth=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,7);

/** Month-only, auditable meter entry, shared by the Billing and Meter screens. */
export function MeterMonthlyEditor({propertyId,rooms,cadence,rollingAnchor,api,post,onSaved}:Props){
 const [roomId,setRoomId]=useState("");
 const [month,setMonth]=useState(currentMonth),[cycleIndex,setCycleIndex]=useState(0),[kind,setKind]=useState<"WATER"|"ELECTRIC">("WATER");
 const [rows,setRows]=useState<Reading[]>([]),[value,setValue]=useState("");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{setRoomId(id=>rooms.some(r=>r.id===id)?id:rooms[0]?.id??"");},[rooms]);
 async function reload(){setLoading(true);try{setRows(await api<Reading[]>(`/properties/${propertyId}/readings`));setError("");}
  catch(e){setError((e as Error).message);}finally{setLoading(false);}}
 useEffect(()=>{let active=true;
  void api<Reading[]>(`/properties/${propertyId}/readings`).then(result=>{if(active){setRows(result);setError("");}})
   .catch(e=>{if(active)setError((e as Error).message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[api,propertyId]);
 const cycles=useMemo(()=>{
  if(!month)return [];
  try{return meterPeriodsStartingInMonth(Number(month.slice(0,4)),Number(month.slice(5)),
   cadence as Cadence,rollingAnchor);}catch{return [];}
 },[month,cadence,rollingAnchor]);
 const activeCycle=cycles[cycleIndex];
 const readingFor=useCallback((id:string)=>{
  if(!id||!activeCycle)return undefined;
  const filtered=rows.filter(r=>r.roomId===id&&r.kind===kind);
  const exact=filtered.find(r=>r.readAt===activeCycle.endExclusive);
  if(exact||cadence!=="MONTHLY")return exact;
  return filtered.filter(r=>r.readAt.slice(0,7)===month&&r.readAt<activeCycle.endExclusive)
   .sort((a,b)=>b.readAt.localeCompare(a.readAt))[0];
 },[rows,month,kind,activeCycle,cadence]);
 const selected=useMemo(()=>readingFor(roomId),[readingFor,roomId]);
 const done=useMemo(()=>rooms.filter(r=>readingFor(r.id)).length,[rooms,readingFor]);
 const before=useMemo(()=>rows.filter(r=>r.roomId===roomId&&r.kind===kind&&r.id!==selected?.id&&
   r.readAt<(selected?.readAt??activeCycle?.endExclusive??"")).sort((a,b)=>b.readAt.localeCompare(a.readAt))[0],[rows,roomId,kind,selected,activeCycle]);
 const position=rooms.findIndex(r=>r.id===roomId);
 const move=(step:number)=>{const next=rooms[position+step];if(next){setRoomId(next.id);setNotice("");setError("");}};
 const used=before&&/^\d+(\.\d+)?$/.test(value.trim())?Number(value)-Number(before.value):null;
 useEffect(()=>setValue(selected?.value??""),[selected?.id,selected?.value,roomId,month,kind]);
 async function save(){
  if(!roomId||!month||!activeCycle||!/^\d{1,11}(?:\.\d{1,3})?$/.test(value.trim())){
   setError("เลือกห้อง เดือน และเลขมิเตอร์ที่ถูกต้อง (ทศนิยมไม่เกิน 3 ตำแหน่ง)");return;
  }
  setBusy(true);setError("");setNotice("");
  try{
   await post(`/properties/${propertyId}/readings`,{roomId,kind,month,
    ...(cadence!=="MONTHLY"?{periodEndExclusive:activeCycle.endExclusive}:{}),value:value.trim()});
   onSaved();await reload();
   setNotice(`บันทึกเลข${kind==="WATER"?"น้ำ":"ไฟ"}รอบ ${month} เรียบร้อย ${selected?"(อัปเดตค่าเดิม)":"(สร้างรายการใหม่)"}`);
  }catch(e){
   const message=(e as Error).message;
   setError(message.includes("METER_READING_USED_BY_INVOICE")?
    "เลขมิเตอร์เดือนนี้ถูกใช้ในใบแจ้งหนี้ที่ออกแล้ว ไม่สามารถแก้ทับได้ กรุณาดำเนินการแก้ไขบิลตามขั้นตอนตรวจสอบ":
    message.includes("METER_REPLACEMENT_BOUNDARY_LOCKED")?
    "วันที่ปิดงวดตรงกับการเปลี่ยนมิเตอร์จริง จึงแก้เลขมิเตอร์ใหม่ทับค่าที่ระบบสร้างอัตโนมัติไม่ได้":message);
  }finally{setBusy(false);}
 }
 const unit=kind==="WATER"?"น้ำ":"ไฟ";
 return <section className="panel meter-editor" aria-label="แก้ไขเลขมิเตอร์รายเดือนก่อนออกบิล">
  <div className="panel-head"><div><h2><Gauge size={19} aria-hidden/> เลขมิเตอร์รายเดือน</h2>
   <p>จดมิเตอร์{unit}แล้ว {done} จาก {rooms.length} ห้อง แก้เลขได้จนกว่าจะออกบิล</p></div>
   <button type="button" className="btn outline icon-only" aria-label="โหลดเลขล่าสุด" onClick={()=>void reload()} disabled={busy||loading}><RefreshCw size={18} aria-hidden/></button></div>
  <progress aria-label={`จดมิเตอร์${unit}แล้ว`} max={Math.max(rooms.length,1)} value={done}/>
  <div className="cols2">
   <label className="field"><span>รอบเดือน</span><input type="month" value={month} onChange={e=>{setMonth(e.target.value);setCycleIndex(0);setNotice("");}}/></label>
   {cadence!=="MONTHLY"&&<label className="field"><span>งวดบิลภายในเดือน</span>
    <select value={cycleIndex} onChange={e=>{setCycleIndex(Number(e.target.value));setNotice("");}}>
     {cycles.length===0&&<option value={0}>ไม่มีงวดบิลสำหรับเดือนนี้</option>}
     {cycles.map((cycle,i)=><option key={cycle.start} value={i}>งวด {i+1} · {thaiPeriod(cycle.start,cycle.endExclusive)}</option>)}
    </select></label>}
   <div className="field"><span id="meter-kind">ประเภทมิเตอร์</span><div className="segmented" role="group" aria-labelledby="meter-kind">
    <button type="button" className="water" aria-pressed={kind==="WATER"} onClick={()=>{setKind("WATER");setNotice("");}}><Droplets size={18} aria-hidden/> น้ำ</button>
    <button type="button" className="electric" aria-pressed={kind==="ELECTRIC"} onClick={()=>{setKind("ELECTRIC");setNotice("");}}><Zap size={18} aria-hidden/> ไฟ</button></div></div>
  </div>
  <form className="meter-entry" onSubmit={e=>{e.preventDefault();void save();}}>
   <div className="room-stepper">
    <button type="button" className="btn outline icon-only" aria-label="ห้องก่อนหน้า" disabled={busy||position<=0} onClick={()=>move(-1)}><ChevronLeft size={22} aria-hidden/></button>
    <label className="field"><span>ห้องพัก</span><select value={roomId} onChange={e=>{setRoomId(e.target.value);setNotice("");}}>
     {rooms.length===0&&<option value="">ไม่มีห้องพัก</option>}
     {rooms.map(room=><option key={room.id} value={room.id}>{room.number}{readingFor(room.id)?" ✓":""}</option>)}</select></label>
    <button type="button" className="btn outline icon-only" aria-label="ห้องถัดไป" disabled={busy||position<0||position>=rooms.length-1} onClick={()=>move(1)}><ChevronRight size={22} aria-hidden/></button>
   </div>
   <label className="field big-number"><span>เลขสะสมปิดรอบเดือน</span><input inputMode="decimal" autoComplete="off" enterKeyHint="done" value={value}
     placeholder="เช่น 128.000" onChange={e=>setValue(e.target.value)}/></label>
   <p className={"meter-note"+(used!==null&&used<0?" warn":"")}>{loading?"กำลังโหลดข้อมูลเลขมิเตอร์…":before?
     `ครั้งก่อน ${before.value}${used===null?"":used<0?" เลขใหม่น้อยกว่าครั้งก่อน ตรวจอีกครั้ง":` ใช้ไป ${used.toLocaleString("th-TH",{maximumFractionDigits:3})} หน่วย`}`:
     "ไม่มีเลขครั้งก่อน การออกบิลครั้งแรกจะเริ่มนับจาก 0"}{selected&&` จดไว้แล้ว ${selected.value}`}</p>
   <button className="btn primary" type="submit" disabled={busy||loading||!roomId||!month||!activeCycle}>{busy?"กำลังบันทึก…":"บันทึก / แก้ไขเลขมิเตอร์เดือนนี้"}</button>
  </form>
  {error&&<p className="notice danger" role="alert">{error}</p>}
  {notice&&<div className="notice success" role="status"><span>{notice}</span>{position<rooms.length-1&&<button type="button" className="btn" onClick={()=>move(1)}>ไปห้อง {rooms[position+1]?.number}</button>}</div>}
 </section>;
}
