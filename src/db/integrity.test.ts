import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "./schema";
const client = new PGlite();
const database = drizzle(client, { schema: s });
beforeAll(async () => {
  await migrate(database, { migrationsFolder: "drizzle" });
  await database.insert(s.household).values([
    { id: "test-a", name: "A" },
    { id: "test-b", name: "B" },
  ]);
  await database
    .insert(s.child)
    .values({
      id: "test-child",
      householdId: "test-a",
      name: "Fictional",
      age: 3,
      startDate: "2027-01-01",
      days: ["Mon"],
      start: "09:00",
      end: "17:00",
      budget: 10000,
      careType: "Centre",
    });
}, 30000);
afterAll(async () => {
  await client.close();
});
describe("database ownership and accounting", () => {
  it("scopes child updates to the owning household", async () => {
    const result = await database
      .update(s.child)
      .set({ name: "Other" })
      .where(
        and(eq(s.child.id, "test-child"), eq(s.child.householdId, "test-b")),
      )
      .returning();
    expect(result).toHaveLength(0);
    const [child] = await database
      .select()
      .from(s.child)
      .where(eq(s.child.id, "test-child"));
    expect(child.name).toBe("Fictional");
  });
  it("prevents duplicate settlement references", async () => {
    const entry = {
      householdId: "test-a",
      units: 4,
      reserved: 0,
      reference: "settlement-test",
    };
    const results = await Promise.allSettled(
      ["one", "two"].map((id) =>
        database.insert(s.ledger).values({ ...entry, id }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
  it("deduplicates concurrent reminder inserts", async () => {
    const job = {
      key: "reminder-test",
      householdId: "test-a",
      body: "Reminder",
      due: new Date(),
    };
    await Promise.all(
      ["job-one", "job-two"].map((id) =>
        database
          .insert(s.job)
          .values({ ...job, id })
          .onConflictDoNothing(),
      ),
    );
    expect(
      await database.select().from(s.job).where(eq(s.job.key, job.key)),
    ).toHaveLength(1);
  });
  it("rolls back all entries on transaction failure", async () => {
    await expect(
      database.transaction(async (tx) => {
        await tx
          .insert(s.ledger)
          .values({
            id: "rollback",
            householdId: "test-a",
            units: -4,
            reserved: 4,
            reference: "rollback",
          });
        throw Error("cancel");
      }),
    ).rejects.toThrow("cancel");
    expect(
      await database.select().from(s.ledger).where(eq(s.ledger.id, "rollback")),
    ).toHaveLength(0);
  });
});
