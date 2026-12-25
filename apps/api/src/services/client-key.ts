import {isIPv6} from "node:net";
/** Address used to count requests.
 * Traefik appends the connecting address to X-Forwarded-For and believes earlier entries only from Cloudflare.
 * So the visitor is the second entry from the end, or the only one when Cloudflare is not in between.
 * The first entry must never be used: anybody can write it. IPv6 counts per /64, the size one household gets. */
export function clientKey(remote:string,forwarded:string|string[]|undefined,trusted:boolean):string{
 if(!trusted||!forwarded)return group(remote);
 const list=(Array.isArray(forwarded)?forwarded.join(","):forwarded).split(",").map(v=>v.trim()).filter(Boolean);
 return group(list.at(-2)??list.at(-1)??remote);
}
function group(address:string):string{
 if(!isIPv6(address)||address.startsWith("::ffff:"))return address;
 const [head,tail]=address.split("::");
 const start=head?head.split(":"):[],end=tail?tail.split(":"):[];
 const full=tail===undefined?start:[...start,...Array(Math.max(0,8-start.length-end.length)).fill("0"),...end];
 return full.slice(0,4).map(part=>part.replace(/^0+(?=.)/,"")).join(":")+"::/64";
}
