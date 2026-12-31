import {createHash,timingSafeEqual} from "node:crypto";
import {jwtVerify,type JWTVerifyGetKey} from "jose";
import {GOOGLE_PREFIX} from "./identity.js";

export type GoogleIdentity={subject:string;name:string;verifiedEmail:string|null};
export const nonceFor=(secret:string)=>createHash("sha256").update(secret).digest("base64url");
export const sameText=(a:string,b:string)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};

/** Checks signature, issuer, audience, time and nonce. Throws for anything that is not a fresh token for this app and this browser. */
export async function verifyGoogleToken(token:string,options:{clientId:string;nonce:string;keys:JWTVerifyGetKey}):Promise<GoogleIdentity>{
 const {payload}=await jwtVerify(token,options.keys,{algorithms:["RS256"],audience:options.clientId,
  issuer:["https://accounts.google.com","accounts.google.com"],requiredClaims:["sub","exp","iat","nonce"],maxTokenAge:"10m",clockTolerance:30});
 if(typeof payload.nonce!=="string"||!sameText(payload.nonce,options.nonce))throw new Error("GOOGLE_NONCE_MISMATCH");
 if(!payload.sub||payload.sub.length>255)throw new Error("GOOGLE_SUBJECT_INVALID");
 if(payload.azp!==undefined&&payload.azp!==options.clientId)throw new Error("GOOGLE_AZP_MISMATCH");
 const email=typeof payload.email==="string"?payload.email.trim().toLowerCase():"";
 // Google is only the authority for Gmail and Workspace addresses; others may have changed hands since they were verified.
 const authoritative=payload.email_verified===true&&(email.endsWith("@gmail.com")||typeof payload.hd==="string");
 const name=typeof payload.name==="string"?payload.name.trim().slice(0,120):"";
 return {subject:GOOGLE_PREFIX+payload.sub,name:name||"ผู้ใช้ Google",verifiedEmail:authoritative?email:null};
}
