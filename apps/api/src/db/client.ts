import postgres from "postgres";
import {drizzle} from "drizzle-orm/postgres-js";
import {config} from "../config.js";
import * as schema from "./schema.js";
export const sqlClient = postgres(config.DATABASE_URL, {max:10,idle_timeout:60,connect_timeout:10,
 connection:{application_name:"apartment",statement_timeout:30000}});
export const db = drizzle(sqlClient, {schema});
