import type {FastifyInstance,FastifyReply} from "fastify";
import {createRemoteJWKSet} from "jose";
import {z} from "zod";
import {config} from "../config.js";
import {AppError,newSessionToken} from "../security.js";
import {nonceFor,sameText,verifyGoogleToken} from "../services/google-identity.js";
import {signIn} from "../services/sign-in.js";

export const GOOGLE_CALLBACK="/v1/auth/google/callback";
const COOKIE="apartment_google_login",COOKIE_PATH="/v1/auth/google";
const keys=createRemoteJWKSet(new URL(config.GOOGLE_TEST_JWKS_URL??"https://www.googleapis.com/oauth2/v3/certs"),{timeoutDuration:8000});
const section=z.string().regex(/^[a-z-]{1,30}$/);
const answer=z.object({state:z.string().max(200),id_token:z.string().min(100).max(8192).optional(),error:z.string().max(100).optional()});
const limit={config:{rateLimit:{max:20,timeWindow:"1 minute"}}};
const home=(reply:FastifyReply,query:Record<string,string>)=>{
 const search=new URLSearchParams(query).toString();
 return reply.header("cache-control","no-store").redirect(config.WEB_ORIGIN+"/"+(search?"?"+search:""),303);
};

/**
 * OpenID Connect sign-in that needs only the public client ID. Google posts a signed ID token back; it is accepted only with the
 * state and nonce of the one-time cookie set in the same browser, so a token made elsewhere cannot sign anybody in.
 */
export async function registerGoogleLoginRoutes(app:FastifyInstance){
 app.get("/v1/auth/google/start",limit,async(req,reply)=>{
  if(!config.GOOGLE_CLIENT_ID)return home(reply,{login:"unavailable"});
  const wanted=section.safeParse((req.query as {section?:unknown}).section);
  const state=newSessionToken(),secret=newSessionToken();
  // SameSite=None because Google's answer is a POST from their site; the cookie is useless without the matching answer.
  reply.setCookie(COOKIE,[state,secret,wanted.success?wanted.data:""].join("."),{httpOnly:true,secure:true,sameSite:"none",path:COOKIE_PATH,maxAge:600});
  const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search=new URLSearchParams({client_id:config.GOOGLE_CLIENT_ID,redirect_uri:config.WEB_ORIGIN+GOOGLE_CALLBACK,response_type:"id_token",
   response_mode:"form_post",scope:"openid email profile",state,nonce:nonceFor(secret),prompt:"select_account"}).toString();
  return reply.header("cache-control","no-store").redirect(url.toString(),303);
 });
 await app.register(async scope=>{
  scope.addContentTypeParser("application/x-www-form-urlencoded",{parseAs:"string",bodyLimit:16384},
   (_req,body,done)=>done(null,Object.fromEntries(new URLSearchParams(String(body)))));
  scope.post(GOOGLE_CALLBACK,limit,async(req,reply)=>{
   const [state,secret,back]=(req.cookies[COOKIE]??"").split(".");
   reply.clearCookie(COOKIE,{path:COOKIE_PATH,secure:true,sameSite:"none"});
   const body=answer.safeParse(req.body);
   if(!config.GOOGLE_CLIENT_ID)return home(reply,{login:"unavailable"});
   if(!body.success||!state||!secret||!sameText(state,body.data.state))return home(reply,{login:"expired"});
   if(!body.data.id_token)return home(reply,{login:body.data.error==="access_denied"?"cancelled":"failed"});
   try{
    const who=await verifyGoogleToken(body.data.id_token,{clientId:config.GOOGLE_CLIENT_ID,nonce:nonceFor(secret),keys});
    await signIn(reply,{subject:who.subject,name:who.name,
     root:!!config.SUPER_ADMIN_GOOGLE_EMAIL&&who.verifiedEmail===config.SUPER_ADMIN_GOOGLE_EMAIL});
    return home(reply,back?{section:back}:{});
   }catch(error){
    if(error instanceof AppError)return home(reply,{login:error.code==="ACCOUNT_DISABLED"?"disabled":"failed"});
    // Only the reason: the token and the person's details never reach the log.
    req.log.warn({reason:error instanceof Error?(error as Error&{code?:string}).code??error.message.slice(0,60):"unknown"},"Google sign-in rejected");
    return home(reply,{login:"failed"});
   }
  });
 });
}
