import {beforeAll,describe,expect,it} from "vitest";
import {createLocalJWKSet,exportJWK,generateKeyPair,SignJWT,type CryptoKey,type JWTPayload,type JWTVerifyGetKey} from "jose";
import {nonceFor,verifyGoogleToken} from "../src/services/google-identity.js";
import {isLineSubject} from "../src/services/identity.js";

const clientId="client.apps.googleusercontent.com",nonce=nonceFor("browser-secret");
let key:CryptoKey,other:CryptoKey,keys:JWTVerifyGetKey;
beforeAll(async()=>{
 const pair=await generateKeyPair("RS256");key=pair.privateKey;other=(await generateKeyPair("RS256")).privateKey;
 keys=createLocalJWKSet({keys:[{...await exportJWK(pair.publicKey),kid:"k",alg:"RS256"}]});
});
const now=()=>Math.floor(Date.now()/1000);
const token=(claims:JWTPayload={},signer=key)=>new SignJWT({iss:"https://accounts.google.com",aud:clientId,sub:"123",nonce,name:"Somchai",
 email:"Owner@gmail.com",email_verified:true,iat:now(),exp:now()+3600,...claims}).setProtectedHeader({alg:"RS256",kid:"k"}).sign(signer);
const verify=(t:string)=>verifyGoogleToken(t,{clientId,nonce,keys});

describe("Google identity",()=>{
 it("accepts a fresh token for this app and keeps it apart from LINE accounts",async()=>{
  const who=await verify(await token());
  expect(who).toEqual({subject:"google:123",name:"Somchai",verifiedEmail:"owner@gmail.com"});
  expect(isLineSubject(who.subject)).toBe(false);
  expect(isLineSubject("U00000000000000000000000000000000")).toBe(true);
 });
 it("rejects forged, foreign, expired, old and replayed tokens",async()=>{
  await expect(verify(await token({},other))).rejects.toThrow();
  for(const bad of [{aud:"another-app"},{iss:"https://evil.example"},{exp:now()-60},{iat:now()-3600},{nonce:nonceFor("other-browser")},{nonce:undefined},{azp:"another-app"},{sub:undefined}])
   await expect(verify(await token(bad)),JSON.stringify(bad)).rejects.toThrow();
  const unsigned=[{alg:"none"},{iss:"https://accounts.google.com",aud:clientId,sub:"123",nonce,iat:now(),exp:now()+60}].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")+".";
  await expect(verify(unsigned)).rejects.toThrow();
 });
 it("trusts an e-mail for the administrator role only when Google is its authority",async()=>{
  expect((await verify(await token({email_verified:false}))).verifiedEmail).toBeNull();
  expect((await verify(await token({email:"a@example.com"}))).verifiedEmail).toBeNull();
  expect((await verify(await token({email:"a@example.com",hd:"example.com"}))).verifiedEmail).toBe("a@example.com");
 });
});
