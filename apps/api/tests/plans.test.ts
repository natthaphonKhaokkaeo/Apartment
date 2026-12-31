import {describe,expect,it} from "vitest";
import {addMonths,effectivePlan,exceedsLimit,nextPeriodEnd,planPrice,PLANS} from "../src/services/plans.js";
const day=86_400_000,now=new Date("2026-12-25T05:00:00Z"),at=(days:number)=>new Date(now.getTime()+days*day);
describe("plan rules",()=>{
 it("treats a missing or FREE row as the free plan",()=>{
  expect(effectivePlan(undefined,now)).toEqual({plan:"FREE",state:"FREE"});
  expect(effectivePlan({plan:"FREE",currentPeriodEnd:null},now)).toEqual({plan:"FREE",state:"FREE"});
 });
 it("keeps a paid plan until its end, then for exactly three days of grace, then falls back to FREE",()=>{
  expect(effectivePlan({plan:"PRO",currentPeriodEnd:at(1)},now)).toEqual({plan:"PRO",state:"ACTIVE"});
  expect(effectivePlan({plan:"PRO",currentPeriodEnd:now},now).state).toBe("ACTIVE");
  expect(effectivePlan({plan:"PRO",currentPeriodEnd:at(-3)},now)).toEqual({plan:"PRO",state:"GRACE"});
  expect(effectivePlan({plan:"PRO",currentPeriodEnd:new Date(at(-3).getTime()-1)},now)).toEqual({plan:"FREE",state:"EXPIRED"});
 });
 it("never expires a paid plan without an end date",()=>{
  expect(effectivePlan({plan:"BUSINESS",currentPeriodEnd:null},now)).toEqual({plan:"BUSINESS",state:"ACTIVE"});
 });
 it("allows exactly the limit and refuses one more, also when already over after a downgrade",()=>{
  expect(exceedsLimit("FREE","rooms",9)).toBe(false);
  expect(exceedsLimit("FREE","rooms",10)).toBe(true);
  expect(exceedsLimit("FREE","rooms",45)).toBe(true);
 });
 it("makes every paid plan at least as generous as the one below",()=>{
  for(const key of Object.keys(PLANS.FREE.limits) as (keyof typeof PLANS.FREE.limits)[]){
   expect(PLANS.PRO.limits[key]).toBeGreaterThan(PLANS.FREE.limits[key]);
   expect(PLANS.BUSINESS.limits[key]).toBeGreaterThan(PLANS.PRO.limits[key]);
  }
  expect(planPrice("PRO","YEARLY")).toBeLessThan(planPrice("PRO","MONTHLY")*12);
 });
 it("adds calendar months without skipping short ones",()=>{
  expect(addMonths(new Date("2027-01-31T00:00:00Z"),1).toISOString().slice(0,10)).toBe("2027-02-28");
  expect(addMonths(new Date("2026-12-25T00:00:00Z"),12).toISOString().slice(0,10)).toBe("2027-12-25");
 });
 it("extends a renewal from the paid end and a lapsed plan from today",()=>{
  expect(nextPeriodEnd({plan:"PRO",currentPeriodEnd:at(10)},"PRO","MONTHLY",now)).toEqual(addMonths(at(10),1));
  expect(nextPeriodEnd({plan:"PRO",currentPeriodEnd:at(-1)},"PRO","MONTHLY",now)).toEqual(addMonths(now,1));
  expect(nextPeriodEnd(undefined,"PRO","YEARLY",now)).toEqual(addMonths(now,12));
 });
 it("carries unused days to another plan by price, never at full length to a dearer one",()=>{
  const end=nextPeriodEnd({plan:"PRO",currentPeriodEnd:at(20)},"BUSINESS","MONTHLY",now);
  const carriedDays=(end.getTime()-addMonths(now,1).getTime())/day;
  expect(carriedDays).toBeCloseTo(20*299/799,5);
 });
});
