import {expect,test,type Page} from "@playwright/test";
import {openNavigation} from "./helpers.js";

const plan=(code:string,name:string,monthlySatang:number,rooms:number,on:boolean)=>({code,name,tagline:"ทดสอบ",monthlySatang,
 yearlySatang:monthlySatang*10,limits:{properties:1,rooms,members:1,lineMessagesPerMonth:30},features:{bulkBilling:on,dataExport:on}});
const plans=[plan("FREE","ฟรี",0,10,false),plan("PRO","โปร",29900,60,true),plan("BUSINESS","ธุรกิจ",79900,500,true)];
const request={id:"req-e2e",plan:"PRO",interval:"YEARLY",amountSatang:299000,status:"PENDING",transferReference:null as string|null,
 reviewNote:null,createdAt:"2026-12-25T04:00:00Z",reviewedAt:null};

async function mock(page:Page,role="USER"){
 const state={pending:null as typeof request|null,posts:[] as {path:string;body:unknown}[],decided:false};
 await page.route("**/v1/**",async route=>{
  const req=route.request(),path=new URL(req.url()).pathname.replace("/v1","");
  const reply=(body:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
  if(req.method()==="POST"){
   state.posts.push({path,body:req.postDataJSON()});
   if(path.endsWith("/rooms"))return reply({error:"PLAN_LIMIT_ROOMS"},402);
   if(path.endsWith("/requests")){state.pending={...request};return reply(state.pending,201);}
   if(path.endsWith("/transfer")){state.pending={...request,transferReference:(req.postDataJSON() as {transferReference:string}).transferReference};return reply(state.pending);}
   if(path.endsWith("/decision")){state.decided=true;return reply({});}
  }
  if(path==="/public/config")return reply({liffId:"1-test",supportContact:null,plans});
  if(path==="/me")return role?reply({id:"u",name:"เจ้าของทดสอบ",role,memberships:[{organizationId:"o",role:"OWNER"}]}):reply({error:"UNAUTHENTICATED"},401);
  if(path==="/organizations")return reply([{id:"o",name:"บัญชีทดสอบ"}]);
  if(path==="/organizations/o/properties")return reply([{id:"p",name:"บ้านทดสอบ",organizationId:"o",address:"",rentSatang:400000,
   waterSatangPerUnit:1800,electricSatangPerUnit:400,cadence:"MONTHLY",rollingAnchor:null,complianceReviewedAt:null}]);
  if(path==="/organizations/o/subscription")return reply({plan:plans[0],state:"FREE",subscribedPlan:"FREE",currentPeriodEnd:null,canManage:true,
   usage:{properties:1,rooms:10,members:0,lineMessagesPerMonth:0},pendingRequest:state.pending,
   payment:state.pending?{accountName:"บัญชีทดสอบ",promptPayPayload:"000201010212"}:null,history:[]});
  if(path==="/admin/subscriptions/requests")return reply(state.decided?[]:[{...request,transferReference:"REF123456",organizationId:"o",organizationName:"หอตัวอย่าง",requesterName:"ผู้ขอ"}]);
  if(path==="/admin/subscriptions"||/\/(rooms|invoices|leases)$/.test(path))return reply([]);
  if(path.endsWith("/overview"))return reply({rooms:0,occupied:0,available:0,totalBilledSatang:0,issuedInvoices:0,
   manuallyApprovedSatang:0,outstandingSatang:0,overdueSatang:0,overdueInvoiceCount:0});
  return reply({error:"FORBIDDEN"},403);
 });
 return state;
}
const noOverflow=async(page:Page)=>expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);

test("public page shows prices and switches to yearly billing",async({page})=>{
 await mock(page,"");await page.goto("/");
 const pro=page.getByRole("article",{name:"แพ็กเกจโปร"});
 await expect(pro).toContainText("299");
 await page.getByRole("button",{name:/รายปี/}).click();
 await expect(pro).toContainText("2,990");
 await noOverflow(page);
});
test("owner at the free limit is told why and led to the plan page",async({page})=>{
 await mock(page);await page.goto("/");
 await (await openNavigation(page)).getByRole("button",{name:"ห้องพัก"}).click();
 await page.locator('input[name="number"]').fill("B1");
 await page.locator('form:has(input[name="number"]) button[type="submit"]').click();
 const alert=page.getByRole("alert");
 await expect(alert).toContainText("จำนวนห้องพักเต็มตามแพ็กเกจแล้ว");
 await alert.getByRole("button",{name:"ดูแพ็กเกจ"}).click();
 await expect(page.getByRole("heading",{name:"แพ็กเกจ",exact:true})).toBeVisible();
});
test("free owner requests an upgrade and sends the transfer reference once",async({page})=>{
 const state=await mock(page);await page.goto("/?section=plan");
 await page.getByRole("button",{name:/รายปี/}).click();
 await page.getByRole("button",{name:"เลือกแพ็กเกจโปร"}).click();
 await expect(page.getByRole("img",{name:/QR พร้อมเพย์/})).toBeVisible();
 await expect(page.getByRole("button",{name:"เลือกแพ็กเกจธุรกิจ"})).toBeDisabled();
 await page.getByLabel("เลขอ้างอิงบนสลิป").fill("REF123456");
 await page.getByRole("button",{name:"ส่งเลขอ้างอิง"}).click();
 await expect(page.getByText(/ไม่ต้องโอนซ้ำ/)).toBeVisible();
 expect(state.posts).toEqual([
  {path:"/organizations/o/subscription/requests",body:{plan:"PRO",interval:"YEARLY"}},
  {path:"/organizations/o/subscription/requests/req-e2e/transfer",body:{transferReference:"REF123456"}}]);
 await noOverflow(page);
});
test("bulk billing is replaced by an upgrade note on the free plan",async({page})=>{
 await mock(page);await page.goto("/?section=billing");
 await expect(page.getByRole("heading",{name:"ออกบิลทุกห้องในครั้งเดียว"})).toBeVisible();
 await expect(page.getByRole("region",{name:"ออกบิลหลายห้อง"})).toHaveCount(0);
});
test("administrator approves only after confirming the money arrived",async({page})=>{
 const state=await mock(page,"SUPER_ADMIN");await page.goto("/?section=admin");
 page.once("dialog",d=>d.dismiss());
 await page.getByRole("button",{name:"พบยอดโอน เปิดใช้"}).click();
 expect(state.posts).toHaveLength(0);
 page.once("dialog",d=>d.accept());
 await page.getByRole("button",{name:"พบยอดโอน เปิดใช้"}).click();
 await expect(page.getByText("ไม่มีคำขอค้างอยู่")).toBeVisible();
 expect(state.posts[0]?.body).toMatchObject({decision:"APPROVE"});
});
