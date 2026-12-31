import {RoomRateOverrides} from "./components/RoomRateOverrides.js";
import {parseSatang} from "./money.js";
import React,{lazy,Suspense,useEffect,useState,useCallback} from "react";
import {createRoot} from "react-dom/client";
import {Building2,LayoutDashboard,DoorOpen,ReceiptText,Gauge,Settings,ShieldCheck,LogOut,ChevronDown,CheckCircle2,AlertTriangle,Wallet,Users,Menu,Wrench,UserRound,Bell,X,Package,FileText,UserPlus,Circle} from "lucide-react";
import {api,ApiError,post} from "./api.js";
import {ErrorBoundary} from "./components/ErrorBoundary.js";
import {UnpaidBills} from "./components/UnpaidBills.js";
import {Fold} from "./components/Fold.js";
import {LandingPage} from "./components/LandingPage.js";
import {limitLabels,thaiDay,thaiPeriod,type LimitKey,type PublicConfig,type Subscription} from "./plan.js";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/500.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "@fontsource/ibm-plex-sans-thai/700.css";
import "./styles.css";
// Each screen is its own file, so a tenant opening one bill does not download the owner console.
const MeterMonthlyEditor=lazy(()=>import("./components/MeterMonthlyEditor.js").then(m=>({default:m.MeterMonthlyEditor})));
const SingleRoomBillingCenter=lazy(()=>import("./components/SingleRoomBillingCenter.js").then(m=>({default:m.SingleRoomBillingCenter})));
const InvoiceRoomReport=lazy(()=>import("./components/InvoiceRoomReport.js").then(m=>({default:m.InvoiceRoomReport})));
const InvoiceCorrectionCenter=lazy(()=>import("./components/InvoiceCorrectionCenter.js").then(m=>({default:m.InvoiceCorrectionCenter})));
const PrivacyCenter=lazy(()=>import("./components/PrivacyCenter.js").then(m=>({default:m.PrivacyCenter})));
const PlatformAdminCenter=lazy(()=>import("./components/PlatformAdminCenter.js").then(m=>({default:m.PlatformAdminCenter})));
const MeterEvidenceCenter=lazy(()=>import("./components/MeterEvidenceCenter.js").then(m=>({default:m.MeterEvidenceCenter})));
const DepositCenter=lazy(()=>import("./components/DepositCenter.js").then(m=>({default:m.DepositCenter})));
const OwnerInvitations=lazy(()=>import("./components/OwnerInvitations.js").then(m=>({default:m.OwnerInvitations})));
const TenantPortal=lazy(()=>import("./components/TenantPortal.js").then(m=>({default:m.TenantPortal})));
const PropertyOperationsReports=lazy(()=>import("./components/PropertyOperationsReports.js").then(m=>({default:m.PropertyOperationsReports})));
const LineOperationsAdmin=lazy(()=>import("./components/LineOperationsAdmin.js").then(m=>({default:m.LineOperationsAdmin})));
const PropertyRateSettings=lazy(()=>import("./components/PropertyRateSettings.js").then(m=>({default:m.PropertyRateSettings})));
const RoomRateHistory=lazy(()=>import("./components/RoomRateHistory.js").then(m=>({default:m.RoomRateHistory})));
const MeterReplacementHistory=lazy(()=>import("./components/MeterReplacementHistory.js").then(m=>({default:m.MeterReplacementHistory})));
const PaymentCenter=lazy(()=>import("./components/PaymentCenter.js").then(m=>({default:m.PaymentCenter})));
const MaintenanceCenter=lazy(()=>import("./components/MaintenanceCenter.js").then(m=>({default:m.MaintenanceCenter})));
const BulkBillingCenter=lazy(()=>import("./components/BulkBillingCenter.js").then(m=>({default:m.BulkBillingCenter})));
const NotificationsInbox=lazy(()=>import("./components/NotificationsInbox.js").then(m=>({default:m.NotificationsInbox})));
const SubscriptionCenter=lazy(()=>import("./components/SubscriptionCenter.js").then(m=>({default:m.SubscriptionCenter})));
const SubscriptionAdmin=lazy(()=>import("./components/SubscriptionAdmin.js").then(m=>({default:m.SubscriptionAdmin})));
const StaffManagement=lazy(()=>import("./components/StaffManagement.js").then(m=>({default:m.StaffManagement})));
const StaffInviteClaim=lazy(()=>import("./components/StaffManagement.js").then(m=>({default:m.StaffInviteClaim})));
const StaffMeterReadings=lazy(()=>import("./components/StaffManagement.js").then(m=>({default:m.StaffMeterReadings})));
type Organization={id:string;name:string;status:string};
type Property={id:string;name:string;organizationId:string;address:string;rentSatang:number;waterSatangPerUnit:number;electricSatangPerUnit:number;cadence:string;rollingAnchor:string|null;complianceReviewedAt:string|null};
type Lease={id:string;roomId:string;tenantName:string;startDate:string;
 endDate:string|null;status:string};
type Room={id:string;number:string;floor:number;status:string;rentOverrideSatang:number|null;waterOverrideSatang:number|null;electricOverrideSatang:number|null};
type Invoice={id:string;roomId:string;amountSatang:number;periodStart:string;periodEnd:string;dueDate:string;status:string;createdAt:string};
type Me={id:string;name:string;role:string;memberships?:{organizationId:string;role:"OWNER"|"MANAGER"|"STAFF"}[];
 propertyGrants?:{propertyId:string;level:"VIEWER"|"METER_READER"}[]};
type Section="overview"|"notifications"|"rooms"|"meter"|"billing"|"reports"|"payments"|"maintenance"|"invites"|"staff"|"tenant"|"plan"|"settings"|"admin"|"profile";
const navGroups:{title:string;items:[Section,string,React.ReactNode][]}[]=[
 {title:"งานประจำ",items:[["overview","ภาพรวม",<LayoutDashboard size={19}/>],["meter","จดมิเตอร์",<Gauge size={19}/>],
  ["billing","ออกบิล",<ReceiptText size={19}/>],["payments","รับชำระเงิน",<Wallet size={19}/>],
  ["maintenance","ซ่อมบำรุง",<Wrench size={19}/>],["notifications","แจ้งเตือน",<Bell size={19}/>]]},
 {title:"หอพัก",items:[["rooms","ห้องพัก",<DoorOpen size={19}/>],["invites","เชิญผู้เช่า",<UserPlus size={19}/>],
  ["reports","รายงานบิลรายห้อง",<FileText size={19}/>],["settings","ตั้งค่า",<Settings size={19}/>]]},
 {title:"บัญชี",items:[["staff","จัดการพนักงาน",<Users size={19}/>],["plan","แพ็กเกจ",<Package size={19}/>],
  ["tenant","สำหรับผู้เช่า",<Building2 size={19}/>],["profile","โปรไฟล์",<UserRound size={19}/>],["admin","Super Admin",<ShieldCheck size={19}/>]]}
];
const sections=navGroups.flatMap(g=>g.items);
const cadenceText:Record<string,string>={MONTHLY:"รายเดือน",SEMI_MONTHLY:"เดือนละ 2 รอบ",EVERY_15_DAYS:"ทุก 15 วัน"};
const roomStatus:Record<string,[string,string]>={OCCUPIED:["มีผู้เช่า","occupied"],AVAILABLE:["ว่าง","vacant"],MAINTENANCE:["ซ่อมบำรุง","repair"]};
const statusOf=(status:string)=>roomStatus[status]??[status,""];
const loginProblems:Record<string,string>={cancelled:"ยังไม่ได้เข้าสู่ระบบ กดปุ่มอีกครั้งเมื่อพร้อม",expired:"ใช้เวลานานเกินไปหรือเปิดคนละเบราว์เซอร์ กดเข้าสู่ระบบอีกครั้ง",
 disabled:"บัญชีนี้ถูกปิดใช้งาน ติดต่อผู้ดูแลระบบ",unavailable:"ยังไม่เปิดให้เข้าสู่ระบบด้วย Google",failed:"Google ยืนยันตัวตนไม่สำเร็จ ลองอีกครั้ง"};
const sectionFromUrl=():Section|null=>{const value=new URLSearchParams(window.location.search).get("section");return sections.some(([id])=>id===value)?value as Section:null;};
const money=(n:number|undefined|null)=>"฿"+((n??0)/100).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2});
const satang=parseSatang;
function dateNow(){return new Date(Date.now()+7*3600000).toISOString().slice(0,10);}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="field"><span>{label}</span>{children}</label>;}
function Panel({title,subtitle,children,action}:{title:string;subtitle?:string;children:React.ReactNode;action?:React.ReactNode}){return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>;}
function App(){
 const [me,setMe]=useState<Me|null>(null),[orgs,setOrgs]=useState<Organization[]>([]),[props,setProps]=useState<Property[]>([]);
 const [orgId,setOrgId]=useState(""),[propertyId,setPropertyId]=useState(""),[section,setSection]=useState<Section>(sectionFromUrl()??"overview");
 const [rooms,setRooms]=useState<Room[]>([]),[leases,setLeases]=useState<Lease[]>([]),
 [invoices,setInvoices]=useState<Invoice[]>([]);
 const [overview,setOverview]=useState<{rooms:number;occupied:number;available:number;totalBilledSatang:number;issuedInvoices:number;manuallyApprovedSatang:number;outstandingSatang:number;overdueSatang:number;overdueInvoiceCount:number}|null>(null);
 const [admin,setAdmin]=useState<{organizationCount:number;propertyCount:number;roomCount:number;invoiceCount:number}|null>(null);
 const [error,setError]=useState(""),[success,setSuccess]=useState(""),[busy,setBusy]=useState(false),[menu,setMenu]=useState(false);
 const [lineBusy,setLineBusy]=useState(false),[hasTenantLease,setHasTenantLease]=useState(false);
 const [correctionInvoiceId,setCorrectionInvoiceId]=useState<string|null>(null);
 const [meterRevision,setMeterRevision]=useState(0);
 const [ready,setReady]=useState(false),[publicConfig,setPublicConfig]=useState<PublicConfig|null>(null);
 const [subscription,setSubscription]=useState<Subscription|null>(null),[planBlocked,setPlanBlocked]=useState(false);
 const property=props.find(p=>p.id===propertyId);
 const orgRole=me?.memberships?.find(m=>m.organizationId===orgId)?.role;
 const isStaff=orgRole==="STAFF";
 const canManageBilling=orgRole==="OWNER"||me?.role==="SUPER_ADMIN";
 const staffGrantLevel=me?.propertyGrants?.find(g=>g.propertyId===propertyId)?.level;
 useEffect(()=>{
  if(!menu)return;
  const onKeyDown=(event:KeyboardEvent)=>{if(event.key==="Escape")setMenu(false);};
  window.addEventListener("keydown",onKeyDown);
  return()=>window.removeEventListener("keydown",onKeyDown);
 },[menu]);
 const notify=(message:string)=>{setError("");setSuccess(message);};
 const [loginProblem,setLoginProblem]=useState("");
 const go=(next:Section)=>{setSection(next);setMenu(false);setError("");setSuccess("");setPlanBlocked(false);window.scrollTo(0,0);};
 useEffect(()=>{void api<PublicConfig>("/public/config").then(c=>{if(Array.isArray(c.plans))setPublicConfig(c);}).catch(()=>{});},[]);
 const loadSubscription=useCallback(async()=>{
  if(!orgId||isStaff){setSubscription(null);return;}
  setSubscription(await api<Subscription>("/organizations/"+orgId+"/subscription"));
 },[orgId,isStaff]);
 // Showing usage is a help, not a gate: the server enforces every limit, so a failed read hides it and nothing else.
 useEffect(()=>{let live=true;setSubscription(null);
  if(orgId&&me&&!isStaff)void api<Subscription>("/organizations/"+orgId+"/subscription").then(x=>{if(live&&x?.plan)setSubscription(x);}).catch(()=>{});
  return()=>{live=false;};
 },[orgId,isStaff,me,props.length,rooms.length]);
 const loadMe=useCallback(async()=>{
  try{const result=await api<Me>("/me");setMe(result);return result;}catch{return null;}
 },[]);
 const loadOrgs=useCallback(async()=>{const items=await api<Organization[]>("/organizations");setOrgs(items);setOrgId(v=>items.some(o=>o.id===v)?v:(items[0]?.id||""));return items;},[]);
 const loadTenantLeases=useCallback(async()=>{try{const items=await api<{leaseId:string}[]>("/tenant/leases");setHasTenantLease(items.length>0);return items;}catch{setHasTenantLease(false);return [] as {leaseId:string}[];}},[]);
 const loadProps=useCallback(async(org:string)=>{const data=await api<Property[]>("/organizations/"+org+"/properties");
  setProps(data);setPropertyId(prev=>data.some(p=>p.id===prev)?prev:(data[0]?.id||""));},[]);
 const loadProperty=useCallback(async(p:string,staff=false)=>{
  if(staff){
   const rs=await api<Room[]>("/properties/"+p+"/rooms");
   setRooms(rs);setInvoices([]);setOverview(null);setLeases([]);return;
  }
  const [rs,ins,ov,ls]=await Promise.all([
    api<Room[]>("/properties/"+p+"/rooms"),
    api<Invoice[]>("/properties/"+p+"/invoices"),
    api<typeof overview>("/properties/"+p+"/overview"),
    api<Lease[]>("/properties/"+p+"/leases")
  ]);
  setRooms(rs);setInvoices(ins);setOverview(ov);setLeases(ls);
 },[]);
 useEffect(()=>{void (async()=>{const user=await loadMe();setReady(true);if(!user)return;const [,tenantLeases]=await Promise.all([loadOrgs(),loadTenantLeases()]);const hasWorkspace=user.role==="SUPER_ADMIN"||(user.memberships?.length??0)>0;const requested=sectionFromUrl();if(!requested||(requested==="overview"&&!hasWorkspace&&tenantLeases.length>0))setSection(hasWorkspace?"overview":tenantLeases.length>0?"tenant":"overview");})();},[loadMe,loadOrgs,loadTenantLeases]);
 useEffect(()=>{if(orgId)void loadProps(orgId).catch(e=>setError(e.message));else {setProps([]);setPropertyId("");}},[orgId,loadProps]);
 useEffect(()=>{if(propertyId)void loadProperty(propertyId,isStaff).catch(e=>setError(e.message));else {setRooms([]);setLeases([]);setInvoices([]);setOverview(null);}},[propertyId,isStaff,loadProperty]);
 useEffect(()=>{if(isStaff&&!["rooms","meter","tenant"].includes(section))setSection("rooms");},[isStaff,section]);
 useEffect(()=>{if(section==="admin"&&me?.role==="SUPER_ADMIN")void api<typeof admin>("/admin/overview").then(setAdmin).catch(e=>setError(e.message));},[section,me?.role]);
 async function run(task:()=>Promise<void>){setBusy(true);setError("");setSuccess("");setPlanBlocked(false);try{await task();}catch(e){setError((e as Error).message);setPlanBlocked(e instanceof ApiError&&e.status===402);}finally{setBusy(false);}}
 // Google sends people back with a short reason; show it once and clean the address.
 useEffect(()=>{const url=new URL(window.location.href),reason=url.searchParams.get("login");if(!reason)return;
  setLoginProblem(loginProblems[reason]??loginProblems.failed);url.searchParams.delete("login");window.history.replaceState(null,"",url);},[]);
 async function login(){
  setLineBusy(true);setError("");
  try{
   const id=publicConfig?.liffId||(import.meta.env.VITE_LIFF_ID as string|undefined);
   if(!id)throw new Error("ยังเข้าสู่ระบบไม่ได้ ผู้ดูแลต้องตั้งค่า LINE Login ก่อน");
   const {default:liff}=await import("@line/liff");
   await liff.init({liffId:id});
   const inLiffBrowser=liff.isInClient();
   if(!liff.isLoggedIn()){
    if(inLiffBrowser)throw new Error("LINE ยังไม่ส่ง session ให้ LIFF กรุณาปิดหน้านี้แล้วเปิดจาก Rich Menu ใน LINE อีกครั้ง");
    liff.login({redirectUri:window.location.href});return;
   }
   const refreshExpiredLineToken=()=>{
    const key="apartment.liff.expired-token-refresh";
    if(sessionStorage.getItem(key)==="1"){sessionStorage.removeItem(key);return false;}
    sessionStorage.setItem(key,"1");
    if(inLiffBrowser)window.location.reload();
    else{liff.logout();liff.login({redirectUri:window.location.href});}
    return true;
   };
   const decoded=liff.getDecodedIDToken();
   if(typeof decoded?.exp==="number"&&decoded.exp*1000<=Date.now()){
    if(refreshExpiredLineToken())return;
    throw new Error("LINE ID Token หมดอายุ กรุณาปิดแล้วเปิด LIFF ใหม่อีกครั้ง");
   }
   const token=liff.getIDToken();
   if(!token)throw new Error("LINE Login ต้องเปิด scope openid เพื่อรับ ID Token");
   try{await post("/auth/line/exchange",{idToken:token});}
   catch(e){
    if(e instanceof ApiError&&e.code==="LINE_ID_TOKEN_EXPIRED"){
     if(refreshExpiredLineToken())return;
     throw new Error("LINE ID Token หมดอายุ กรุณาปิดแล้วเปิด LIFF ใหม่อีกครั้ง");
    }
    throw e;
   }
   sessionStorage.removeItem("apartment.liff.expired-token-refresh");
   const user=await loadMe();
   if(!user)throw new Error("LINE ยืนยันตัวตนแล้ว แต่สร้างเซสชันเว็บไม่สำเร็จ กรุณาลองอีกครั้ง");
   const [orgItems,tenantLeases]=await Promise.all([loadOrgs(),loadTenantLeases()]);
   const hasWorkspace=user.role==="SUPER_ADMIN"||(user.memberships?.length??0)>0||orgItems.length>0;
   const requested=sectionFromUrl();
   setSection(requested&&!(requested==="overview"&&!hasWorkspace&&tenantLeases.length>0)?requested:hasWorkspace?"overview":tenantLeases.length>0?"tenant":"overview");
   setMenu(false);notify("เข้าสู่ระบบเรียบร้อย");
  }catch(e){setError((e as Error).message);}finally{setLineBusy(false);}
 }
 async function createOrg(form:FormData){await run(async()=>{await post("/organizations",{name:String(form.get("name"))});await loadMe();await loadOrgs();notify("เพิ่มบัญชีเจ้าของหอพักเรียบร้อย");});}
 async function createProperty(form:FormData){if(!orgId)return;await run(async()=>{
  await post("/organizations/"+orgId+"/properties",{name:String(form.get("name")),address:String(form.get("address")),
   rentSatang:satang(String(form.get("rent"))),waterSatangPerUnit:satang(String(form.get("water"))),
   electricSatangPerUnit:satang(String(form.get("electric"))),cadence:String(form.get("cadence")),
   rollingAnchor:form.get("cadence")==="EVERY_15_DAYS"?String(form.get("anchor")):null,dueDays:7});
  await loadProps(orgId);notify("เพิ่มหอพักเรียบร้อย");
 });}
 async function createRoom(form:FormData){if(!property)return;await run(async()=>{
  const roomRate=(key:string)=>form.get(key+"Default")==="on"?null:satang(String(form.get(key)??""));
  await post("/properties/"+property.id+"/rooms",{number:String(form.get("number")),floor:Number(form.get("floor")),
   rentOverrideSatang:roomRate("rent"),waterOverrideSatang:roomRate("water"),electricOverrideSatang:roomRate("electric")});
  await loadProperty(property.id);notify("เพิ่มห้องพักแล้ว");
 });}
 async function overrideRoom(form:FormData){if(!property)return;await run(async()=>{
  const id=String(form.get("roomId"));const b:Record<string,number|null>={};
  for(const k of ["rent","water","electric"]){const raw=String(form.get(k)??"").trim();
    b[k+"OverrideSatang"]=raw===""?null:satang(raw);}
  await post("/properties/"+property.id+"/rooms/"+id+"/rates",{
   ...b,effectiveFrom:String(form.get("effectiveFrom")),
   reason:String(form.get("reason")||"").trim()
  });
  await loadProperty(property.id);notify("บันทึกอัตราห้องตามวันที่มีผลแล้ว โดยไม่แก้ไขบิลเก่า");
 });}
 async function createLease(form:FormData){if(!property)return;await run(async()=>{
  await post("/properties/"+property.id+"/leases",{roomId:String(form.get("roomId")),
   tenantName:String(form.get("name")),startDate:String(form.get("start"))});
  await loadProperty(property.id);notify("บันทึกสัญญาเช่าแล้ว");
 });}
 async function moveOut(form:FormData){
  if(!property)return;
  const leaseId=String(form.get("leaseId"));
  const lease=leases.find(l=>l.id===leaseId);
  if(!lease||!window.confirm("ยืนยันปิดสัญญา "+lease.tenantName+
    " หลังตรวจยอดคงค้างและส่งมอบห้องแล้ว? การดำเนินการนี้ย้อนกลับไม่ได้"))return;
  await run(async()=>{
   await post("/properties/"+property.id+"/leases/"+leaseId+"/move-out",{
    endExclusive:String(form.get("endExclusive")),
    roomDisposition:String(form.get("roomDisposition")),
    confirmedHandover:true
   });
   await loadProperty(property.id);
   notify("ปิดสัญญาและปรับสถานะห้องเรียบร้อย ข้อมูลบิลเดิมยังอยู่");
  });
 }
 async function meterSwap(form:FormData){
  if(!property)return;
  if(!window.confirm("ยืนยันเปลี่ยนมิเตอร์จริง? ระบบจะเก็บค่าปิดมิเตอร์เก่าและค่าเปิดมิเตอร์ใหม่เป็นประวัติถาวร"))return;
  await run(async()=>{
   const roomId=String(form.get("roomId"));
   await post("/properties/"+property.id+"/rooms/"+roomId+"/meter-replacements",{
    roomId,kind:String(form.get("kind")),replacedAt:String(form.get("replacedAt")),
    oldSerial:String(form.get("oldSerial")),newSerial:String(form.get("newSerial")),
    oldClosingValue:String(form.get("oldClosingValue")),
    newOpeningValue:String(form.get("newOpeningValue")),
    evidenceRef:String(form.get("evidenceRef")),reason:String(form.get("reason"))
   });
   notify("บันทึกการเปลี่ยนมิเตอร์พร้อมค่าปิดเก่า/ค่าเริ่มใหม่แล้ว");
  });
 }
 async function compliance(form:FormData){if(!property)return;await run(async()=>{
  await post("/admin/properties/"+property.id+"/compliance",{evidenceRef:String(form.get("evidence")),
   waterAllowedMax:satang(String(form.get("waterMax"))),electricAllowedMax:satang(String(form.get("electricMax")))});
  await loadProps(orgId);notify("บันทึกการตรวจสอบอัตราแล้ว");
 });}
 async function logout(){await run(async()=>{await post("/auth/logout",{});setMe(null);setOrgs([]);setOrgId("");setPropertyId("");setHasTenantLease(false);setSection("overview");notify("ออกจากระบบแล้ว");});}
 const form=(fn:(data:FormData)=>Promise<void>,content:React.ReactNode)=>(
  <form className="form" onSubmit={e=>{e.preventDefault();void fn(new FormData(e.currentTarget));}}>{content}<button className="btn primary" disabled={busy} type="submit">{busy?"กำลังบันทึก...":"บันทึกข้อมูล"}</button></form>);
 if(!me){
  if(!ready)return <div className="boot" role="status">กำลังเปิดระบบ…</div>;
  return <LandingPage config={publicConfig} busy={lineBusy} error={error||loginProblem} onLogin={()=>void login()} section={sectionFromUrl()}/>;
 }
 const tenantOnly=hasTenantLease&&!me.memberships?.length&&me.role!=="SUPER_ADMIN";
 const visible=(id:Section)=>{
  if(id==="admin")return me.role==="SUPER_ADMIN";
  if(id==="staff"||id==="reports")return canManageBilling;
  if(id==="profile")return true;
  if(tenantOnly)return id==="tenant";
  if(isStaff)return ["rooms","meter","tenant"].includes(id);
  if(id==="plan")return !!orgId;
  return true;
 };
 const nearLimit=subscription?(["rooms","properties"] as LimitKey[]).find(k=>subscription.usage[k]>=subscription.plan.limits[k]*(k==="rooms"?.8:1.01)):undefined;
 const setup=property&&!isStaff?[
  {done:rooms.length>0,label:"เพิ่มห้องพัก",to:"rooms" as Section},
  {done:leases.length>0,label:"เปิดสัญญาเช่าให้ผู้เช่าคนแรก",to:"rooms" as Section},
  {done:!!property.complianceReviewedAt,label:"รอผู้ดูแลระบบตรวจอัตราค่าน้ำค่าไฟ",to:null},
  {done:invoices.length>0,label:"ออกบิลใบแรก",to:"billing" as Section}
 ]:[];
 const jump=(id:string)=>{go("tenant");window.setTimeout(()=>document.getElementById(id)?.scrollIntoView({block:"start"}),80);};
 const tabs:[string,React.ReactNode,()=>void,boolean][]=tenantOnly?[
  ["บิลของฉัน",<ReceiptText size={22}/>,()=>jump("tenant-invoices"),section==="tenant"],["แจ้งซ่อม",<Wrench size={22}/>,()=>jump("tenant-maintenance"),false],
  ["โปรไฟล์",<UserRound size={22}/>,()=>go("profile"),section==="profile"]
 ]:(isStaff?["rooms","meter","tenant"]:["overview","meter","billing","payments"]).flatMap(id=>{const found=sections.find(x=>x[0]===id);
  return found?[[id==="payments"?"รับเงิน":found[1],found[2],()=>go(found[0]),section===id] as [string,React.ReactNode,()=>void,boolean]]:[];});
 const floors=[...new Set(rooms.map(x=>x.floor))].sort((a,b)=>b-a);
 const propertyFields=<><Field label="ชื่อหอพัก"><input name="name" required placeholder="บ้านสุขใจ"/></Field><Field label="ที่อยู่"><input name="address" placeholder="ที่อยู่หอพัก"/></Field>
  <div className="cols3"><Field label="ค่าเช่า / เดือน (บาท)"><input name="rent" type="number" step=".01" min="0" required defaultValue="4000"/></Field><Field label="ค่าน้ำ / หน่วย (บาท)"><input name="water" type="number" step=".01" min="0" required defaultValue="18"/></Field><Field label="ค่าไฟ / หน่วย (บาท)"><input name="electric" type="number" step=".01" min="0" required defaultValue="4"/></Field></div>
  <Field label="รอบบิล"><select name="cadence" defaultValue="MONTHLY"><option value="MONTHLY">รายเดือน</option><option value="SEMI_MONTHLY">เดือนละ 2 รอบ</option><option value="EVERY_15_DAYS">ทุก 15 วัน (ต้องระบุวันเริ่มนับ)</option></select></Field><Field label="วันเริ่มนับรอบ (เฉพาะแบบทุก 15 วัน)"><input name="anchor" type="date"/></Field></>;
 return <div className="shell">
  {menu&&<div aria-hidden="true" className="sidebar-backdrop" onClick={()=>setMenu(false)}/>}
  <aside id="apartme-primary-sidebar" className={"sidebar "+(menu?"expanded":"")}>
   <button type="button" className="sidebar-close" aria-label="ปิดเมนู" onClick={()=>setMenu(false)}><X size={18}/> ปิดเมนู</button>
   <div className="brand"><div className="brand-symbol"><Building2 size={23}/></div><span>ApartMe<small>ระบบจัดการหอพัก</small></span></div>
   <nav aria-label="เมนูหลัก">{navGroups.map(group=>{const items=group.items.filter(([id])=>visible(id));
    return items.length>0&&<div className="nav-group" key={group.title}><div className="nav-caption">{group.title}</div>
     {items.map(([id,label,icon])=><button key={id} type="button" aria-current={section===id?"page":undefined} onClick={()=>go(id)} className={"nav-item "+(section===id?"selected":"")}>{icon}<span>{label}</span></button>)}</div>;})}</nav>
   <div className="aside-bottom"><div className="avatar">{me.name.slice(0,1).toUpperCase()}</div><div><b>{me.name}</b><small>{me.role==="SUPER_ADMIN"?"Super Admin":isStaff?"พนักงาน":tenantOnly?"ผู้เช่า":orgRole==="OWNER"?"เจ้าของ":orgRole?"ผู้จัดการ":"บัญชีใหม่"}</small></div><button onClick={()=>void logout()} aria-label="ออกจากระบบ" className="logout"><LogOut size={18}/></button></div>
  </aside>
  <div className="workspace">
   <header className="topbar"><div className="top-left"><h1>{sections.find(x=>x[0]===section)?.[1]||"ภาพรวม"}</h1></div>
    {!tenantOnly&&orgs.length>0&&<div className="selectors"><label className={orgs.length===1?"only-one":undefined}><span>บัญชีเจ้าของ</span><select value={orgId} onChange={e=>setOrgId(e.target.value)}>{orgs.map(o=><option value={o.id} key={o.id}>{o.name}</option>)}</select></label>
      <label><span>หอพัก</span><select value={propertyId} onChange={e=>setPropertyId(e.target.value)}>{props.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label></div>}
   </header>
   <main className="content">
    {error&&<div className="notice danger" role="alert"><AlertTriangle size={18}/><span>{error}</span>{planBlocked&&<button type="button" className="btn outline" onClick={()=>go("plan")}>ดูแพ็กเกจ</button>}</div>}
    {success&&<div className="notice success" role="status"><CheckCircle2 size={18}/>{success}</div>}
    {subscription&&nearLimit&&(section==="overview"||section==="rooms")&&!isStaff&&<div className="notice plan-hint" role="note"><Package size={18}/><span>{limitLabels[nearLimit].label}ใช้ไป {subscription.usage[nearLimit]} จาก {subscription.plan.limits[nearLimit]} {limitLabels[nearLimit].unit}ของแพ็กเกจ{subscription.plan.name}</span><button type="button" className="btn quiet" onClick={()=>go("plan")}>ดูแพ็กเกจ</button></div>}
    <ErrorBoundary key={section}><Suspense fallback={<p className="loading" role="status">กำลังโหลด…</p>}>
    {section==="notifications"&&<NotificationsInbox api={api}/>}
    {orgs.length===0&&section==="overview"&&<Panel title="สร้างบัญชีเจ้าของหอพัก" subtitle="ผู้ใช้หนึ่งคนสามารถมีหลายบัญชีและหลายหอพักได้">{form(createOrg,<Field label="ชื่อบัญชีเจ้าของ"><input name="name" required minLength={2} placeholder="เช่น บริษัท บ้านรุ่งเรือง"/></Field>)}</Panel>}
    {orgId&&props.length===0&&!isStaff&&!["tenant","plan","profile","admin","notifications"].includes(section)&&<Panel title="เพิ่มหอพักแห่งแรก" subtitle="ราคาที่ตั้งตรงนี้ใช้กับทุกห้อง และปรับแยกรายห้องได้ภายหลัง">{form(createProperty,propertyFields)}</Panel>}
    {property&&section==="overview"&&<>
      <div className="stats">
       <div className="stat lead"><span>ยอดค้างชำระ</span><strong>{money(overview?.outstandingSatang)}</strong><small>{overview?.overdueInvoiceCount?`เลยกำหนด ${overview.overdueInvoiceCount} ใบ รวม ${money(overview.overdueSatang)}`:"ไม่มีบิลเลยกำหนด"}</small></div>
       <div className="stat"><span>ห้องมีผู้เช่า</span><strong>{overview?`${overview.occupied} / ${overview.rooms}`:"—"}</strong><small>จากห้องทั้งหมด</small></div>
       <div className="stat"><span>ห้องว่าง</span><strong>{overview?.available??"—"}</strong><small>พร้อมเปิดเช่า</small></div>
       <div className="stat wide"><span>ออกบิลสะสม</span><strong>{money(overview?.totalBilledSatang)}</strong><small>ยอดเรียกเก็บ ไม่ใช่ยอดรับเงิน</small></div>
      </div>
      {canManageBilling&&<UnpaidBills propertyId={property.id} propertyName={property.name} today={dateNow()} api={api}/>}
      {setup.some(x=>!x.done)&&<Panel title="เริ่มใช้งาน" subtitle="ทำครบแล้วรายการนี้จะหายไปเอง"><ol className="setup">{setup.map(x=><li key={x.label} className={x.done?"done":undefined}>
       {x.done?<CheckCircle2 size={20} aria-hidden/>:<Circle size={20} aria-hidden/>}<span>{x.label}<span className="sr-only">{x.done?" (เสร็จแล้ว)":" (ยังไม่เสร็จ)"}</span></span>{!x.done&&x.to&&<button type="button" className="btn quiet" onClick={()=>go(x.to!)}>ไปทำ</button>}</li>)}</ol></Panel>}
      <Panel title={"ผังห้อง "+property.name} subtitle="เรียงตามชั้น"><div className="floor-plan">{floors.map(floor=><div className="floor" key={floor}><span className="floor-name">ชั้น {floor}</span><div className="room-grid">{rooms.filter(x=>x.floor===floor).map(x=>{const [text,tone]=statusOf(x.status);return <div className={"room-tile "+tone} key={x.id}><b>{x.number}</b><small>{text}</small></div>;})}</div></div>)}</div>{rooms.length===0&&<p className="empty">ยังไม่มีห้องพัก เพิ่มห้องแรกได้ที่เมนูห้องพัก</p>}</Panel>
      <Panel title="ภาพรวมยอดเรียกเก็บและรับชำระ" subtitle="ยอดอนุมัติเป็นการตรวจสอบด้วยมือของเจ้าของหอพัก ไม่ใช่หลักฐานจาก Bank API"><div className="payment-figures"><div><small>อนุมัติรับชำระสะสม</small><strong>{money(overview?.manuallyApprovedSatang)}</strong></div><div><small>ยอดบิลคงเหลือทั้งหมด</small><strong>{money(overview?.outstandingSatang)}</strong></div><div><small>ยอดเลยกำหนด ({overview?.overdueInvoiceCount??0} ใบ)</small><strong>{money(overview?.overdueSatang)}</strong></div></div></Panel>
      <div className="two-col"><Panel title="ค่าบริการเริ่มต้น" subtitle="ค่าเช่าและค่าน้ำไฟของหอพักเป็นค่าเริ่มต้น ห้องที่ราคาแตกต่างสามารถกำหนดอัตรารายห้องได้"><div className="rate-row"><span>ค่าเช่ารายเดือน</span><b>{money(property.rentSatang)}</b></div><div className="rate-row"><span>ค่าน้ำ / หน่วย</span><b>{money(property.waterSatangPerUnit)}</b></div><div className="rate-row"><span>ค่าไฟ / หน่วย</span><b>{money(property.electricSatangPerUnit)}</b></div></Panel>
      <Panel title="สถานะออกบิล" subtitle="ความพร้อมก่อนส่งใบแจ้งหนี้"><div className="rate-row"><span>รอบบิล</span><b>{cadenceText[property.cadence]??property.cadence}</b></div><div className="rate-row"><span>การยืนยันอัตราค่าน้ำไฟ</span><span className={"pill "+(property.complianceReviewedAt?"vacant":"occupied")}>{property.complianceReviewedAt?"ตรวจแล้ว":"รออนุมัติ"}</span></div><div className="rate-row"><span>ใบแจ้งหนี้ที่ออก</span><b>{overview?.issuedInvoices??0} ใบ</b></div></Panel></div>
      {canManageBilling&&<PropertyOperationsReports api={api} propertyId={property.id} canExport={subscription?.plan.features.dataExport!==false}/>}
    </>}
    {property&&section==="rooms"&&isStaff&&<Panel title="ห้องพักที่ได้รับสิทธิ์" subtitle="แสดงเฉพาะหอพักที่เจ้าของอนุญาต ไม่มีข้อมูลค่าเช่าหรือข้อมูลส่วนตัวผู้เช่า">
      <div className="room-grid">{rooms.map(r=><div className="room-tile" key={r.id}>
       <b>{r.number}</b><small>ชั้น {r.floor}</small><span className="pill">{statusOf(r.status)[0]}</span>
      </div>)}</div>{rooms.length===0&&<p className="empty">ยังไม่มีห้องพัก</p>}
     </Panel>}
    {property&&section==="rooms"&&!isStaff&&<><Fold open={rooms.length===0} title="เพิ่มห้องพักใหม่" subtitle="ค่าเช่าและค่าน้ำไฟเริ่มจากค่าเริ่มต้นของหอพัก และปรับแยกเฉพาะห้องได้">{form(createRoom,<><div className="cols2"><Field label="หมายเลขห้อง"><input name="number" required placeholder="A101"/></Field><Field label="ชั้น"><input name="floor" type="number" min="0" defaultValue="1" required/></Field></div><RoomRateOverrides property={property}/></>)}</Fold>
      <Panel title="รายการห้องพัก" subtitle="นัดเปลี่ยนอัตรารายห้องตามวันที่เริ่มรอบบิล: เว้นว่างเพื่อใช้ราคาของหอพัก"><div className="room-list">{rooms.map(r=><details className="room-detail" key={r.id}><summary><span className="room-number"><DoorOpen size={20}/>{r.number} <small>ชั้น {r.floor}</small></span><span className={"pill "+statusOf(r.status)[1]}>{statusOf(r.status)[0]}</span><ChevronDown size={17}/></summary>
      {canManageBilling&&form(overrideRoom,<><input name="roomId" type="hidden" value={r.id}/><div className="cols3"><Field label="ค่าเช่า (บาท)"><input name="rent" type="number" min="0" step=".01" placeholder={String(property.rentSatang/100)} defaultValue={r.rentOverrideSatang===null?"":String(r.rentOverrideSatang/100)}/></Field><Field label="ค่าน้ำ (บาท)"><input name="water" type="number" min="0" step=".01" placeholder={String(property.waterSatangPerUnit/100)} defaultValue={r.waterOverrideSatang===null?"":String(r.waterOverrideSatang/100)}/></Field><Field label="ค่าไฟ (บาท)"><input name="electric" type="number" min="0" step=".01" placeholder={String(property.electricSatangPerUnit/100)} defaultValue={r.electricOverrideSatang===null?"":String(r.electricOverrideSatang/100)}/></Field></div><div className="cols3"><Field label="วันที่มีผล (วันเริ่มรอบบิล)">
       <input name="effectiveFrom" required type="date" min={dateNow()}/>
      </Field><Field label="เหตุผลปรับราคา">
       <input name="reason" required minLength={12} maxLength={500}
        placeholder="ระบุเหตุผลการเปลี่ยนอัตราห้อง"/>
      </Field></div></>)}{canManageBilling&&<RoomRateHistory propertyId={property.id}
        roomId={r.id} api={api}/>}</details>)}</div></Panel>
      <Panel title="เปิดสัญญาเช่าห้อง" subtitle="เริ่มต้นผูกผู้เช่าเข้ากับห้องว่างก่อนจดมิเตอร์และออกบิล">{form(createLease,<div className="cols3"><Field label="ห้องว่าง"><select name="roomId" required>{rooms.filter(r=>r.status==="AVAILABLE").map(r=><option key={r.id} value={r.id}>{r.number}</option>)}</select></Field><Field label="ชื่อผู้เช่า"><input name="name" placeholder="ชื่อ-นามสกุล" required/></Field><Field label="วันเริ่มสัญญา"><input name="start" type="date" required defaultValue={dateNow()}/></Field></div>)}</Panel></>}
    {property&&section==="rooms"&&canManageBilling&&
      <Fold title="สิ้นสุดสัญญาและย้ายออก (Owner)"
       subtitle="ต้องมีเลขมิเตอร์วันสิ้นสุด บิลรอบสุดท้าย และชำระยอดครบทุกใบก่อนคืนห้อง">
       {leases.some(l=>l.status==="ACTIVE")?
        form(moveOut,<div className="cols3">
         <Field label="สัญญาที่ต้องการปิด"><select required name="leaseId">
          {leases.filter(l=>l.status==="ACTIVE").map(l=><option key={l.id} value={l.id}>
           {rooms.find(r=>r.id===l.roomId)?.number??"ห้อง"} — {l.tenantName}
          </option>)}
         </select></Field>
         <Field label="วันสิ้นสุด (ไม่รวมวันนี้)"><input required type="date"
          name="endExclusive" max={dateNow()} defaultValue={dateNow()}/></Field>
         <Field label="สถานะห้องหลังส่งมอบ"><select required name="roomDisposition">
          <option value="MAINTENANCE">รอตรวจ/ซ่อมบำรุง</option>
          <option value="AVAILABLE">ว่าง พร้อมให้เช่า</option>
         </select></Field>
         <p className="hint">ต้องตรวจสอบการคืนเงินประกันและภาระผูกพันตามสัญญานอกระบบก่อนยืนยัน
          ระบบจะไม่ตัดยอดหนี้หรือคืนเงินให้อัตโนมัติ</p>
        </div>):<p className="hint">ไม่มีสัญญาเช่าที่กำลังใช้งาน</p>}
      </Fold>}
    {property&&section==="meter"&&<>{(!isStaff||staffGrantLevel==="METER_READER")&&
      <MeterMonthlyEditor propertyId={property.id} rooms={rooms} cadence={property.cadence}
       rollingAnchor={property.rollingAnchor} api={api} post={post} onSaved={()=>setMeterRevision(x=>x+1)}/>} {canManageBilling&&<Fold title="เปลี่ยนมิเตอร์น้ำ/ไฟ (Owner)"
       subtitle="บันทึกหมายเลขเครื่อง ค่าปิดเก่า ค่าเริ่มใหม่ และเลขอ้างอิงหลักฐาน">
       {form(meterSwap,<div className="cols2">
        <Field label="ห้อง"><select name="roomId">
         {rooms.map(r=><option key={r.id} value={r.id}>{r.number}</option>)}
        </select></Field>
        <Field label="ประเภท"><select name="kind">
         <option value="WATER">น้ำ</option><option value="ELECTRIC">ไฟ</option>
        </select></Field>
        <Field label="วันที่เปลี่ยน"><input type="date" required
         name="replacedAt" max={dateNow()} defaultValue={dateNow()}/></Field>
        <Field label="Serial มิเตอร์เก่า"><input name="oldSerial" required minLength={3}/></Field>
        <Field label="Serial มิเตอร์ใหม่"><input name="newSerial" required minLength={3}/></Field>
        <Field label="เลขปิดมิเตอร์เก่า"><input name="oldClosingValue" required
         inputMode="decimal" placeholder="123.000"/></Field>
        <Field label="เลขเริ่มมิเตอร์ใหม่"><input name="newOpeningValue" required
         inputMode="decimal" placeholder="0.000"/></Field>
        <Field label="เลขอ้างอิงหลักฐานการส่งมอบ"><input name="evidenceRef" required minLength={8}
         placeholder="เลขเอกสารหรือ ID รูปที่จัดเก็บ"/></Field>
        <Field label="เหตุผล"><input name="reason" required minLength={12}
         maxLength={500}/></Field>
       </div>)}
      </Fold>}
      <MeterEvidenceCenter key={property.id} propertyId={property.id} rooms={rooms} canUpload={!isStaff||staffGrantLevel==="METER_READER"} canReview={canManageBilling} api={api} post={post}/>
      {canManageBilling&&<MeterReplacementHistory propertyId={property.id} rooms={rooms} api={api}/>}
      {isStaff&&<StaffMeterReadings key={property.id} propertyId={property.id} rooms={rooms} api={api}/>}
      {!isStaff&&<div className="hint"><Gauge size={19}/> ระบบบันทึกค่าเริ่มใหม่ในวันที่เปลี่ยนโดยอัตโนมัติ และรวมหน่วยการใช้งานข้ามมิเตอร์ก่อนออกบิล ต้องมีค่าที่ต้นและปลายรอบบิลด้วย</div>}</>}
    {property&&section==="billing"&&<><Fold title="แก้เลขมิเตอร์ก่อนออกบิล" subtitle="จดครบแล้วข้ามได้เลย"><MeterMonthlyEditor key={property.id} propertyId={property.id} rooms={rooms} cadence={property.cadence} rollingAnchor={property.rollingAnchor} api={api} post={post} onSaved={()=>setMeterRevision(x=>x+1)}/></Fold>{canManageBilling&&<>{subscription?.plan.features.bulkBilling===false?<Panel title="ออกบิลทุกห้องในครั้งเดียว" subtitle="ตรวจยอดทุกห้องในตารางเดียว แล้วยืนยันออกทั้งชุด มีในแพ็กเกจโปรขึ้นไป" action={<button type="button" className="btn outline" onClick={()=>go("plan")}>ดูแพ็กเกจ</button>}><p className="hint">แพ็กเกจปัจจุบันออกบิลรายห้องได้ไม่จำกัด ที่ช่องด้านล่าง</p></Panel>:<BulkBillingCenter key={`${property.id}-${meterRevision}`} propertyId={property.id} cadence={property.cadence} api={api} post={post} onIssued={()=>loadProperty(property.id)}/>}<InvoiceCorrectionCenter propertyId={property.id} api={api} post={post} initialInvoiceId={correctionInvoiceId} onIssued={()=>loadProperty(property.id)}/></>}<SingleRoomBillingCenter key={`${property.id}-${meterRevision}`} propertyId={property.id} cadence={property.cadence} rooms={rooms} post={post} onIssued={()=>loadProperty(property.id)}/>
      <Panel title="ใบแจ้งหนี้ที่ออกแล้ว" subtitle="ยอดเป็นหนี้ตั้งต้น; การรับชำระตรวจโดยเจ้าของจากหลักฐาน และยังไม่เชื่อม Bank API"><div className="table-scroll"><table className="cards"><thead><tr><th>หมายเลขห้อง</th><th>รอบบิล</th><th>ครบกำหนด</th><th>ยอดเงิน</th><th>สถานะ</th><th>PDF</th></tr></thead><tbody>{invoices.map(i=><tr key={i.id}><td data-label="ห้อง"><b>{rooms.find(r=>r.id===i.roomId)?.number??"-"}</b></td><td data-label="รอบบิล">{thaiPeriod(i.periodStart,i.periodEnd)}</td><td data-label="ครบกำหนด">{thaiDay(i.dueDate)}</td><td data-label="ยอดเงิน">{money(i.amountSatang)}</td><td data-label="สถานะ"><span className={"pill "+(i.status==="VOID"?"":"vacant")}>{i.status==="VOID"?"ยกเลิก":"ออกแล้ว"}</span></td><td><a className="btn outline" href={"/v1/properties/"+property.id+"/invoices/"+i.id+"/billing-notice.pdf"} target="_blank" rel="noopener noreferrer">ดาวน์โหลด PDF</a></td></tr>)}</tbody></table>{invoices.length===0&&<p className="empty">ยังไม่มีบิล</p>}</div></Panel></>}
    {property&&section==="reports"&&canManageBilling&&
      <InvoiceRoomReport propertyId={property.id} propertyName={property.name} rooms={rooms} api={api}
       onIssue={()=>{setCorrectionInvoiceId(null);setSection("billing");}}
       onEdit={id=>{setCorrectionInvoiceId(id);setSection("billing");}}/>}
    {property&&section==="payments"&&<>{canManageBilling?<><PaymentCenter key={property.id} propertyId={property.id} api={api} post={post}/><DepositCenter key={"deposit-"+property.id} propertyId={property.id} leases={leases} actorId={me.id} api={api} post={post}/></>:<Panel title="การเงินสำหรับเจ้าของหอพัก" subtitle="ผู้จัดการสามารถดูสถานะการดำเนินงานจากเจ้าของที่มีสิทธิ์ตรวจสอบการชำระเงิน"><p>การตั้งค่าบัญชี รายการแจ้งชำระ และการปรับปรุงบัญชีต้องดำเนินการโดยเจ้าของ</p></Panel>}</>}
    {property&&section==="maintenance"&&!isStaff&&<MaintenanceCenter key={property.id} propertyId={property.id} rooms={rooms} api={api} post={post} onRoomChanged={()=>loadProperty(property.id,isStaff)}/>}
    {property&&section==="invites"&&<OwnerInvitations key={property.id} propertyId={property.id} canApprove={canManageBilling} api={api} post={post}/>}
    {section==="staff"&&canManageBilling&&<StaffManagement key={orgId} orgId={orgId} properties={props} api={api} post={post}/>}
    {section==="profile"&&me&&<Panel title="โปรไฟล์ของฉัน" subtitle="ข้อมูลบัญชีที่ใช้เข้าสู่ระบบ"><div className="profile-summary"><div className="profile-avatar">{me.name.slice(0,1).toUpperCase()}</div><div><h2>{me.name}</h2><p>{me.role==="SUPER_ADMIN"?"ผู้ดูแลระบบ":hasTenantLease&&!me.memberships?.length?"ผู้เช่า":canManageBilling?"เจ้าของหอพัก":orgRole==="STAFF"?"พนักงาน":"สมาชิก"}</p></div></div><div className="profile-actions"><button className="btn outline" onClick={()=>void logout()}>ออกจากระบบ</button></div></Panel>}
    {section==="tenant"&&<><TenantPortal api={api} post={post}/><StaffInviteClaim post={post}/></>}
    {property&&section==="settings"&&canManageBilling&&<PropertyRateSettings key={property.id} propertyId={property.id} cadence={property.cadence} current={property} api={api} post={post} onSaved={()=>void loadProps(orgId)}/>}
    {property&&section==="settings"&&<Panel title="ข้อมูลหอพัก" subtitle="ราคาตั้งต้นที่ใช้กับบิลใหม่"><div className="rate-row"><span>ชื่อหอพัก</span><b>{property.name}</b></div><div className="rate-row"><span>ที่อยู่</span><b>{property.address||"—"}</b></div><div className="rate-row"><span>รอบออกบิล</span><b>{cadenceText[property.cadence]??property.cadence}</b></div><div className="rate-row"><span>ค่าเช่า</span><b>{money(property.rentSatang)}</b></div><div className="rate-row"><span>ค่าน้ำ</span><b>{money(property.waterSatangPerUnit)}/หน่วย</b></div><div className="rate-row"><span>ค่าไฟ</span><b>{money(property.electricSatangPerUnit)}/หน่วย</b></div></Panel>}
    {property&&section==="settings"&&!isStaff&&<Panel title="เพิ่มหอพักอีกแห่ง" subtitle={subscription?`ใช้ไป ${subscription.usage.properties} จาก ${subscription.plan.limits.properties} แห่งของแพ็กเกจ${subscription.plan.name}`:undefined}>
     {subscription&&subscription.usage.properties>=subscription.plan.limits.properties?<button type="button" className="btn outline" onClick={()=>go("plan")}>อัปเกรดเพื่อเพิ่มหอพัก</button>:<details><summary className="btn outline">กรอกข้อมูลหอพักใหม่</summary>{form(createProperty,propertyFields)}</details>}</Panel>}
    {section==="plan"&&orgId&&!isStaff&&<SubscriptionCenter key={orgId} orgId={orgId} data={subscription} plans={publicConfig?.plans??[]} supportContact={publicConfig?.supportContact??null} post={post} reload={loadSubscription}/>}
    {section==="admin"&&me.role==="SUPER_ADMIN"&&<><PlatformAdminCenter api={api}/><SubscriptionAdmin api={api}/><PrivacyCenter admin api={api} post={post}/><LineOperationsAdmin organizationId={orgId} api={api} post={post}/><div className="stats"><div className="stat"><span>เจ้าของทั้งหมด</span><strong>{admin?.organizationCount??"—"}</strong></div><div className="stat"><span>หอพักทั้งหมด</span><strong>{admin?.propertyCount??"—"}</strong></div><div className="stat"><span>ห้องทั้งหมด</span><strong>{admin?.roomCount??"—"}</strong></div><div className="stat"><span>ใบแจ้งหนี้</span><strong>{admin?.invoiceCount??"—"}</strong></div></div>
      {property&&<Panel title="ตรวจสอบข้อกำหนดค่าน้ำและค่าไฟ" subtitle="Super Admin เท่านั้น — ระบุหลักฐานอัตราที่กฎหมายและผู้ให้บริการอนุญาตก่อนเปิดออกบิล">{form(compliance,<><Field label="อ้างอิงหลักฐาน/เอกสารการตรวจสอบ"><input name="evidence" required minLength={8} placeholder="เอกสาร/URL/เลขอ้างอิง"/></Field><div className="cols2"><Field label="เพดานค่าน้ำ / หน่วย (บาท)"><input name="waterMax" required type="number" step=".01" min="0"/></Field><Field label="เพดานค่าไฟ / หน่วย (บาท)"><input name="electricMax" required type="number" step=".01" min="0"/></Field></div></>)}</Panel>}</>}
    </Suspense></ErrorBoundary>
   </main><footer className="footer">ApartMe ระบบบันทึกยอดรับเงินตามที่เจ้าของตรวจ ไม่ได้ยืนยันกับธนาคาร</footer>
  </div>
  <div className={"tabbar"+(menu?" is-hidden":"")} role="group" aria-label="ทางลัด">
   {tabs.map(([label,icon,open,active])=><button type="button" key={label} className={active?"selected":undefined} aria-current={active?"page":undefined} onClick={open}>{icon}<span>{label}</span></button>)}
   <button type="button" onClick={()=>setMenu(true)} aria-label="เมนู" aria-expanded={menu} aria-controls="apartme-primary-sidebar"><Menu size={22}/><span>เมนู</span></button>
  </div>
 </div>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><ErrorBoundary><App/></ErrorBoundary></React.StrictMode>);
