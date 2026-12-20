import { db } from "@/db";
import * as s from "@/db/schema";
import { randomUUID } from "crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { sendReminder } from "./email";
export async function schedule() {
  await db.delete(s.rateBucket).where(lte(s.rateBucket.expires, new Date()));
  const rows = await db
    .select()
    .from(s.offer)
    .innerJoin(s.application, eq(s.offer.applicationId, s.application.id))
    .where(eq(s.offer.status, "Pending"));
  for (const { offer: o, application: a } of rows) {
    if (+o.deadline <= Date.now()) {
      await db
        .update(s.offer)
        .set({ status: "Expired" })
        .where(and(eq(s.offer.id, o.id), eq(s.offer.status, "Pending")));
      await db
        .insert(s.job)
        .values({
          id: randomUUID(),
          key: "expired:" + o.id,
          householdId: a.householdId,
          body: "A placement offer has expired",
          due: new Date(),
        })
        .onConflictDoNothing();
      continue;
    }
    const key = "offer:" + o.id + ":" + o.deadline.toISOString();
    await db
      .insert(s.job)
      .values({
        id: randomUUID(),
        key,
        householdId: a.householdId,
        body: "Placement offer deadline approaching",
        due: new Date(+o.deadline - 86400000),
      })
      .onConflictDoNothing();
  }
  const requests = await db.select().from(s.swap);
  for (const r of requests) {
    if (
      ["Open", "Offer received"].includes(r.status) &&
      +(r.expires || r.start) <= Date.now()
    ) {
      const updated = await db
        .update(s.swap)
        .set({ status: "Expired" })
        .where(and(eq(s.swap.id, r.id), eq(s.swap.status, r.status)))
        .returning();
      if (updated.length)
        await db
          .insert(s.job)
          .values({
            id: randomUUID(),
            key: "swap-expired:" + r.id,
            householdId: r.householdId,
            body: "A backup request expired",
            due: new Date(),
          })
          .onConflictDoNothing();
    }
  }
  const apps = await db.select().from(s.application);
  for (const a of apps) {
    if (a.followUp && !a.archived)
      await db
        .insert(s.job)
        .values({
          id: randomUUID(),
          key: "followup:" + a.id + ":" + a.followUp,
          householdId: a.householdId,
          body: "A waitlist follow up is due",
          due: new Date(a.followUp + "T12:00:00Z"),
        })
        .onConflictDoNothing();
  }
}
export async function deliver() {
  const due = await db
    .select()
    .from(s.job)
    .where(and(eq(s.job.done, false), lte(s.job.due, new Date())));
  for (const j of due) {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`select id from reminder_job where id = ${j.id} for update`,
        );
        const [current] = await tx
          .select()
          .from(s.job)
          .where(eq(s.job.id, j.id));
        if (current.done || current.attempts >= 5) return;
        await tx
          .insert(s.notification)
          .values({
            id: randomUUID(),
            key: j.key,
            householdId: j.householdId,
            body: j.body,
          })
          .onConflictDoNothing();
        const recipients = await tx
          .select({ id: s.user.id })
          .from(s.user)
          .innerJoin(s.member, eq(s.user.id, s.member.userId))
          .where(
            and(
              eq(s.member.householdId, j.householdId),
              eq(s.user.emailNotifications, true),
            ),
          );
        for (const recipient of recipients)
          await tx
            .insert(s.emailDelivery)
            .values({ id: randomUUID(), jobId: j.id, userId: recipient.id })
            .onConflictDoNothing();
        await tx
          .update(s.job)
          .set({ done: true, attempts: current.attempts + 1 })
          .where(eq(s.job.id, j.id));
      });
    } catch {
      await db
        .update(s.job)
        .set({ attempts: sql`${s.job.attempts}+1` })
        .where(eq(s.job.id, j.id));
    }
  }
  const emails = await db
    .select()
    .from(s.emailDelivery)
    .innerJoin(s.user, eq(s.emailDelivery.userId, s.user.id))
    .innerJoin(s.job, eq(s.emailDelivery.jobId, s.job.id))
    .where(eq(s.emailDelivery.sent, false));
  for (const row of emails) {
    if (row.email_delivery.attempts >= 5) continue;
    try {
      // Claim the delivery under a row lock so concurrent workers cannot send it together.
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`select id from email_delivery where id = ${row.email_delivery.id} for update`,
        );
        const [current] = await tx
          .select()
          .from(s.emailDelivery)
          .where(eq(s.emailDelivery.id, row.email_delivery.id));
        if (current.sent || current.attempts >= 5) return;
        const [recipient] = await tx
          .select()
          .from(s.user)
          .where(eq(s.user.id, current.userId));
        if (recipient.emailNotifications)
          await sendReminder(
            recipient.email,
            row.reminder_job.body,
            current.id,
          );
        await tx
          .update(s.emailDelivery)
          .set({ sent: true, attempts: current.attempts + 1 })
          .where(eq(s.emailDelivery.id, current.id));
      });
    } catch {
      await db
        .update(s.emailDelivery)
        .set({ attempts: sql`${s.emailDelivery.attempts}+1` })
        .where(eq(s.emailDelivery.id, row.email_delivery.id));
    }
  }
}
