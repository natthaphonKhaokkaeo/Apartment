/** Applies the checked-in migrations without drizzle-kit, so the production image needs no development packages. */
import {fileURLToPath} from "node:url";
import {drizzle} from "drizzle-orm/postgres-js";
import {migrate} from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url=process.env.DATABASE_URL;
if(!url)throw new Error("DATABASE_URL_REQUIRED");
const client=postgres(url,{max:1,onnotice:()=>{}});
try{
 // One migration run at a time, even if two deployments overlap.
 await client`select pg_advisory_lock(72853019948)`;
 await migrate(drizzle(client),{migrationsFolder:fileURLToPath(new URL("../drizzle",import.meta.url))});
 console.log("MIGRATIONS_OK");
}finally{await client.end({timeout:5});}
