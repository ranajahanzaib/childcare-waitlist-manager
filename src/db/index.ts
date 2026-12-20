import { PGlite } from "@electric-sql/pglite";
import { drizzle as pgDrizzle } from "drizzle-orm/node-postgres";
import { drizzle as liteDrizzle } from "drizzle-orm/pglite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Pool } from "pg";
import * as schema from "./schema";
const globalDb=globalThis as unknown as { database?:ReturnType<typeof pgDrizzle<typeof schema>> };
function connect(){
 if(process.env.DATABASE_URL) return pgDrizzle(new Pool({connectionString:process.env.DATABASE_URL}),{schema});
 // Local embedded PostgreSQL is for development only.
 if(process.env.NODE_ENV==="production") throw new Error("DATABASE_URL is required");
 const location=process.env.PGLITE_DATA_DIR||".data/pglite";
 mkdirSync(dirname(location),{recursive:true});
 return liteDrizzle(new PGlite(location),{schema}) as unknown as ReturnType<typeof pgDrizzle<typeof schema>>;
}
let instance:ReturnType<typeof pgDrizzle<typeof schema>>|undefined=globalDb.database;
export const db=new Proxy({} as ReturnType<typeof pgDrizzle<typeof schema>>,{
 get(_target,key){
  instance??=connect();
  if(process.env.NODE_ENV!=="production") globalDb.database=instance;
  const value=Reflect.get(instance,key);
  return typeof value==="function"?value.bind(instance):value;
 }
});
