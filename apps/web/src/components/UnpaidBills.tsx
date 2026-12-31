import {useEffect,useState} from "react";
import {MessageCircle} from "lucide-react";
import {thaiDay,thaiPeriod} from "../plan.js";
type Bill={id:string;roomNumber:string;tenantName:string;periodStart:string;periodEnd:string;dueDate:string;outstandingSatang:number};
type Report={items:Bill[];limited:boolean;summary:{outstandingSatang:number}};
const baht=(satang:number)=>"฿"+(satang/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2});
const lateDays=(due:string,today:string)=>Math.round((Date.parse(today)-Date.parse(due))/86400000);
/** The owner sends this from their own chat app, so it carries no bank details and no private file. */
export function reminderText(bill:Bill,propertyName:string,origin:string){
 return [`แจ้งยอดค้างชำระ ${propertyName} ห้อง ${bill.roomNumber}`,`รอบบิล ${thaiPeriod(bill.periodStart,bill.periodEnd)}`,
  `ยอดคงเหลือ ${baht(bill.outstandingSatang)}`,`ครบกำหนด ${thaiDay(bill.dueDate)}`,
  `ดูบิลและแจ้งโอน: ${origin}/?section=tenant&openExternalBrowser=1`,"หากโอนแล้ว ขออภัยและโปรดแจ้งสลิปให้ทราบ"].join("\n");
}
const FIRST=5;
/** Who still owes money, oldest due date first. The server does the filtering, so old debts are never cut off by newer bills. */
export function UnpaidBills({propertyId,propertyName,today,api}:{propertyId:string;propertyName:string;today:string;api:<T>(path:string)=>Promise<T>}){
 const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[all,setAll]=useState(false);
 useEffect(()=>{let cancelled=false;setReport(null);setError("");setNotice("");setAll(false);
  api<Report>(`/properties/${propertyId}/invoice-room-report?unpaid=true`).then(r=>{if(!cancelled)setReport(r);})
   .catch(e=>{if(!cancelled)setError((e as Error).message);});
  return()=>{cancelled=true;};
 },[api,propertyId]);
 async function remind(bill:Bill){
  const text=reminderText(bill,propertyName,window.location.origin);setNotice("");
  try{
   if(navigator.share){await navigator.share({text});return;}
   await navigator.clipboard.writeText(text);setNotice(`คัดลอกข้อความของห้อง ${bill.roomNumber} แล้ว นำไปวางในแชทได้เลย`);
  }catch(e){if((e as Error).name!=="AbortError")setNotice("เปิดการแชร์ไม่ได้ ลองอีกครั้ง");}
 }
 if(error)return <p className="notice danger" role="alert">โหลดรายการค้างชำระไม่ได้: {error}</p>;
 if(!report||report.items.length===0)return null;
 const shown=all?report.items:report.items.slice(0,FIRST);
 return <section className="panel unpaid" aria-label="บิลค้างชำระ">
  <div className="panel-head"><div><h2>บิลค้างชำระ</h2><p>เรียงจากครบกำหนดก่อน กดทวงเพื่อส่งข้อความผ่านแอปแชทของคุณเอง</p></div></div>
  <ul>{shown.map(bill=>{const late=lateDays(bill.dueDate,today);return <li key={bill.id}>
   <div><b>ห้อง {bill.roomNumber}</b><small>{bill.tenantName}</small></div>
   <div className="unpaid-amount"><b>{baht(bill.outstandingSatang)}</b><small className={late>0?"late":undefined}>{late>0?`เลยกำหนด ${late} วัน`:late===0?"ครบกำหนดวันนี้":`ครบกำหนด ${thaiDay(bill.dueDate)}`}</small></div>
   <button type="button" className="btn outline" aria-label={`ทวงห้อง ${bill.roomNumber} รอบ ${thaiPeriod(bill.periodStart,bill.periodEnd)}`} onClick={()=>void remind(bill)}><MessageCircle size={17} aria-hidden/>ทวง</button>
  </li>;})}</ul>
  {report.items.length>FIRST&&<button type="button" className="btn quiet" onClick={()=>setAll(!all)}>{all?"ย่อรายการ":`ดูทั้งหมด ${report.items.length}${report.limited?"+":""} ใบ`}</button>}
  {all&&report.limited&&<p className="hint">แสดง 250 ใบที่ครบกำหนดก่อน</p>}
  {notice&&<p className="notice success" role="status">{notice}</p>}
 </section>;
}
