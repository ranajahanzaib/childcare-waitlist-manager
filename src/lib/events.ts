import { db } from "@/db";
import { job } from "@/db/schema";
import { randomUUID } from "crypto";
export async function enqueue(householdId: string, body: string, key: string) {
  await db
    .insert(job)
    .values({ id: randomUUID(), householdId, body, key, due: new Date() })
    .onConflictDoNothing();
}
