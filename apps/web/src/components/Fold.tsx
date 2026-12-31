import type React from "react";
import {ChevronDown} from "lucide-react";
/** A panel that stays closed until needed, so rarely used forms do not push daily work down the phone screen. */
export function Fold({title,subtitle,open=false,children}:{title:string;subtitle?:string;open?:boolean;children:React.ReactNode}){
 return <details className="panel fold" open={open}><summary><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><ChevronDown size={20} aria-hidden/></summary>
  <div className="fold-body">{children}</div></details>;
}
