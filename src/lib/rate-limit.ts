import { db } from "@/db";
import { rateBucket } from "@/db/schema";
import { sql } from "drizzle-orm";
export async function allowMutation(userId: string, now = Date.now()) {
  const minute = Math.floor(now / 60000);
  const [bucket] = await db
    .insert(rateBucket)
    .values({
      key: userId + ":" + minute,
      count: 1,
      expires: new Date((minute + 2) * 60000),
    })
    .onConflictDoUpdate({
      target: rateBucket.key,
      set: { count: sql`${rateBucket.count}+1` },
    })
    .returning();
  return bucket.count <= 120;
}
