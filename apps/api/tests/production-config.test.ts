import {spawnSync} from "node:child_process";
import {describe,expect,it} from "vitest";
const good={NODE_ENV:"production",DATABASE_URL:"postgresql://unused:unused@127.0.0.1:1/unused",LINE_CHANNEL_ID:"synthetic",
 WEB_ORIGIN:"https://example.test",COOKIE_SECURE:"true",EVIDENCE_STORAGE_DRIVER:"local",
 PAYMENT_EVIDENCE_DIR:"/data/evidence",EVIDENCE_MALWARE_SCANNER:"clamav"};
const load=(extra:Record<string,string>)=>spawnSync(process.execPath,["--import","tsx","--input-type=module","-e",
 "try{await import('./src/config.ts');console.log('ACCEPTED')}catch(e){console.error(e.message);process.exitCode=12}"],
 {cwd:process.cwd(),env:{...process.env,...good,...extra},encoding:"utf8",timeout:8000});
describe("production start gate",()=>{
 it("starts with private storage, scanner, HTTPS and secure cookies",()=>{expect(load({}).stdout).toContain("ACCEPTED");});
 it.each([
  ["no evidence folder",{PAYMENT_EVIDENCE_DIR:""},"PAYMENT_EVIDENCE_DIR_REQUIRED"],
  ["no malware scanner",{EVIDENCE_MALWARE_SCANNER:"disabled"},"MALWARE_SCANNER_REQUIRED_IN_PRODUCTION"],
  ["plain http",{WEB_ORIGIN:"http://example.test"},"WEB_ORIGIN_MUST_USE_HTTPS_IN_PRODUCTION"],
  ["insecure cookies",{COOKIE_SECURE:"false"},"COOKIE_SECURE is required in production"]
 ])("refuses %s",(_name,extra,message)=>{
  const result=load(extra as Record<string,string>);
  expect(result.status).toBe(12);expect(result.stderr).toContain(message);
 });
});
