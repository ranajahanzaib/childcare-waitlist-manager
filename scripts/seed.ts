import { eq } from "drizzle-orm";
import { db } from "../src/db";
import * as s from "../src/db/schema";
import { getAuth } from "../src/lib/auth";
const names = [
  "Morgan Bennett",
  "Taylor Brooks",
  "Jordan Ellis",
  "Sam Rivera",
  "Casey Park",
];
const providers = [
  "Willow Grove Early Learning",
  "Maple House Nursery",
  "Little Finch Centre",
  "Oakwood Montessori",
  "Cedar Lane Childcare",
  "Bright Meadow",
  "Harbour Kids",
  "Sunrise Nursery",
  "Riverbend Early Years",
  "Birch Tree Centre",
  "Pinecone Academy",
  "Meadowbrook",
  "Elm House",
  "Bluebird Childcare",
  "Fernhill",
];
const day = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const id = (p: string, i: number) => p + i;
async function main() {
  if (process.env.NODE_ENV === "production")
    throw Error("Demo seeding is disabled in production");
  for (const [email, name, role] of [
    ["provider@waitlist.local", "Willow Staff", "provider"],
    ["admin@waitlist.local", "Demo Administrator", "admin"],
  ]) {
    let [u] = await db.select().from(s.user).where(eq(s.user.email, email));
    if (!u) {
      await getAuth().api.signUpEmail({
        body: { name, email, password: "Demo-Workspace-2026!" },
      });
      [u] = await db.select().from(s.user).where(eq(s.user.email, email));
    }
    await db.update(s.user).set({ role }).where(eq(s.user.id, u.id));
  }
  const [staffUser] = await db
    .select()
    .from(s.user)
    .where(eq(s.user.email, "provider@waitlist.local"));
  // Staff membership is inserted after providers are created.

  for (let i = 0; i < 5; i++) {
    const email =
      i === 0 ? "parent@waitlist.local" : `parent${i}@waitlist.local`;
    let u = await db.select().from(s.user).where(eq(s.user.email, email));
    if (!u.length) {
      await getAuth().api.signUpEmail({
        body: { name: names[i], email, password: "Demo-Workspace-2026!" },
      });
      u = await db.select().from(s.user).where(eq(s.user.email, email));
    }
    await db
      .insert(s.household)
      .values({ id: id("h", i), name: names[i].split(" ")[1] + " household" })
      .onConflictDoNothing();
    await db
      .insert(s.member)
      .values({ userId: u[0].id, householdId: id("h", i) })
      .onConflictDoNothing();
  }
  for (let i = 0; i < 8; i++)
    await db
      .insert(s.child)
      .values({
        id: id("c", i),
        householdId: id("h", i < 2 ? 0 : i - 1 > 4 ? 4 : i - 1),
        name: ["Avery", "Noah", "Mila", "Leo", "Ivy", "Theo", "Ella", "Finn"][
          i
        ],
        age: 3,
        startDate: "2027-01-04",
        days: day,
        start: "08:30",
        end: "17:00",
        budget: 180000,
        careType: "Centre care",
        travel: "Within 20 minutes",
      })
      .onConflictDoNothing();
  for (let i = 0; i < 15; i++)
    await db
      .insert(s.provider)
      .values({
        id: id("p", i),
        name: providers[i],
        type: ["Childcare centre", "Nursery", "Montessori"][i % 3],
        area: "Toronto West",
      })
      .onConflictDoNothing();
  await db
    .insert(s.staff)
    .values({ userId: staffUser.id, providerId: "p0", role: "Manager" })
    .onConflictDoNothing();
  for (let i = 0; i < 25; i++)
    await db
      .insert(s.application)
      .values({
        id: id("a", i),
        householdId: id("h", i < 5 ? 0 : Math.floor(i / 5)),
        childId: id("c", i < 5 ? 0 : Math.min(7, Math.floor(i / 5) + 1)),
        providerId: id("p", i % 15),
        applied: "2026-11-12",
        status:
          i < 5
            ? [
                "Offer received",
                "Waitlisted",
                "Waitlisted",
                "Applied",
                "Offer received",
              ][i]
            : "Waitlisted",
        position: i === 1 ? 12 : null,
        confirmed: i === 1 ? "2026-12-12" : null,
        deposit: i === 1 ? 25000 : 0,
        depositStatus: i === 1 ? "Paid" : "Unpaid",
        refundable: i !== 2,
        followUp: i === 1 ? "2026-12-22" : null,
      })
      .onConflictDoNothing();
  for (let i = 0; i < 8; i++)
    await db
      .insert(s.offer)
      .values({
        id: id("o", i),
        applicationId: id("a", [0, 4, 5, 6, 7, 8, 9, 10][i]),
        startDate: "2027-01-04",
        days: i % 2 ? day : day.slice(0, 4),
        start: "08:00",
        end: "17:30",
        monthly: i === 0 ? 142000 : 158000,
        deadline: new Date(
          Date.now() + (i === 0 ? 2 : i === 1 ? 6 : -i) * 86400000,
        ),
        status: i > 1 ? "Expired" : "Pending",
        terms: "Deposit due upon acceptance.",
      })
      .onConflictDoNothing();
  await db
    .insert(s.arrangement)
    .values({
      id: "arr0",
      householdId: "h0",
      childId: "c0",
      providerId: "p3",
      startDate: "2026-09-01",
      days: ["Mon", "Tue", "Wed"],
      start: "09:00",
      end: "15:00",
      timezone: "America/Toronto",
    })
    .onConflictDoNothing();
  for (let i = 0; i < 3; i++)
    await db
      .insert(s.circle)
      .values({
        id: id("g", i),
        name: ["West End Care Circle", "Maple Neighbours", "Parkside Parents"][
          i
        ],
        area: "Toronto West",
        ownerId: "h0",
        rules: "Guardian consent required. No swaps during contagious illness.",
      })
      .onConflictDoNothing();
  for (let i = 1; i < 3; i++)
    await db
      .insert(s.circleMember)
      .values({ circleId: id("g", i), householdId: "h0" })
      .onConflictDoNothing();
  await db
    .insert(s.availability)
    .values({
      id: "demo-availability",
      providerId: "p0",
      date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      capacity: 2,
    })
    .onConflictDoNothing();
  for (let i = 0; i < 5; i++)
    await db
      .insert(s.circleMember)
      .values({ circleId: "g0", householdId: id("h", i) })
      .onConflictDoNothing();
  for (let i = 0; i < 20; i++)
    await db
      .insert(s.swap)
      .values({
        id: id("s", i),
        circleId: "g0",
        householdId: id("h", i % 5),
        start: new Date(Date.now() + (i + 1) * 86400000),
        end: new Date(Date.now() + (i + 1) * 86400000 + 7200000),
        children: 1,
        consent: true,
        area: "Toronto West",
        expires: new Date(Date.now() + (i + 1) * 86400000),
        reason: ["Provider closure", "Schedule conflict", "Holiday coverage"][
          i % 3
        ],
        status: i < 15 ? "Open" : "Completed",
      })
      .onConflictDoNothing();
  for (const [id, offset, status] of [
    ["demo-upcoming", 7, "Confirmed"],
    ["demo-completed", -7, "Completed"],
  ] as const) {
    const start = new Date(Date.now() + offset * 86400000);
    await db
      .insert(s.swap)
      .values({
        id,
        circleId: "g0",
        householdId: "h0",
        providerId: "h1",
        start,
        end: new Date(+start + 3600000),
        children: 1,
        reason: "Schedule conflict",
        area: "Toronto West",
        requirements: "Standard care",
        consent: true,
        status,
      })
      .onConflictDoNothing();
    await db
      .insert(s.ledger)
      .values({
        id: id + "-reserve",
        householdId: "h0",
        units: -4,
        reserved: 4,
        reference: id + ":reserve",
      })
      .onConflictDoNothing();
    if (status === "Completed") {
      await db
        .insert(s.ledger)
        .values([
          {
            id: id + "-settle",
            householdId: "h0",
            units: 0,
            reserved: -4,
            reference: id + ":settle",
          },
          {
            id: id + "-earn",
            householdId: "h1",
            units: 4,
            reserved: 0,
            reference: id + ":earn",
          },
        ])
        .onConflictDoNothing();
    }
  }
  for (let i = 0; i < 5; i++)
    await db
      .insert(s.ledger)
      .values({
        id: id("l", i),
        householdId: id("h", i),
        units: 24,
        reserved: 0,
        reference: "seed-" + i,
      })
      .onConflictDoNothing();
  for (let i = 0; i < 4; i++)
    await db
      .insert(s.history)
      .values({
        id: id("e", i),
        householdId: "h0",
        entity: providers[i],
        action: [
          "Offer received",
          "Waitlist position confirmed",
          "Application submitted",
          "Follow-up scheduled",
        ][i],
        createdAt: new Date(Date.now() - i * 86400000),
      })
      .onConflictDoNothing();
  console.log(
    "Fictional demo data seeded. Parent: parent@waitlist.local / Demo-Workspace-2026!",
  );
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
