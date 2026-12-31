import type {FastifyReply} from "fastify";
import {config} from "../config.js";
import {db} from "../db/client.js";
import {sessions,users} from "../db/schema.js";
import {AppError,newSessionToken,tokenHash} from "../security.js";
const WEEK=604800;
/** The one place that turns a verified identity into an account and a session. `root` only ever adds the administrator role. */
export async function signIn(reply:FastifyReply,identity:{subject:string;name:string;root:boolean}){
 const role=identity.root?{platformRole:"SUPER_ADMIN"}:{};
 const [user]=await db.insert(users).values({lineSubject:identity.subject,displayName:identity.name,...role})
  .onConflictDoUpdate({target:users.lineSubject,set:{displayName:identity.name,...role}}).returning();
 if(user.status!=="ACTIVE")throw new AppError(403,"ACCOUNT_DISABLED");
 const token=newSessionToken();
 await db.insert(sessions).values({userId:user.id,tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+WEEK*1000)});
 reply.setCookie("apartment_session",token,{httpOnly:true,secure:config.COOKIE_SECURE==="true",sameSite:"lax",path:"/",maxAge:WEEK});
 return user;
}
