import {describe,expect,it} from "vitest";
import {clientKey} from "../src/services/client-key.js";
describe("rate limit address",()=>{
 it("ignores the header unless the proxy is trusted",()=>{
  expect(clientKey("172.18.0.3","203.0.113.9",false)).toBe("172.18.0.3");
  expect(clientKey("172.18.0.3",undefined,true)).toBe("172.18.0.3");
 });
 it("uses the visitor that Cloudflare reported, not Cloudflare",()=>{
  expect(clientKey("172.18.0.3","203.0.113.9, 172.68.1.1",true)).toBe("203.0.113.9");
 });
 it("uses the only entry when the visitor came straight to the server",()=>{
  expect(clientKey("172.18.0.3","203.0.113.9",true)).toBe("203.0.113.9");
 });
 it("cannot be changed by entries the visitor adds in front",()=>{
  expect(clientKey("172.18.0.3","1.1.1.1, 2.2.2.2, 203.0.113.9, 172.68.1.1",true)).toBe("203.0.113.9");
 });
 it("counts one IPv6 household as one visitor",()=>{
  const a=clientKey("x","2001:db8:12:34:aaaa::1, 172.68.1.1",true),b=clientKey("x","2001:0db8:0012:0034:ffff:1:2:3, 172.68.1.1",true);
  expect(a).toBe(b);expect(clientKey("x","2001:db8:12:35::1, 172.68.1.1",true)).not.toBe(a);
 });
});
