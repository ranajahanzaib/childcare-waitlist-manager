"use server";
import { db } from "@/db";
import * as s from "@/db/schema";
import { randomUUID } from "crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getAuth } from "./auth";
import { enqueue } from "./events";
import { allowMutation } from "./rate-limit";
export async function portalAccess() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const [staff] = await db
    .select()
    .from(s.staff)
    .where(eq(s.staff.userId, session.user.id));
  return { user: session.user, staff };
}
export async function providerAction(f: FormData) {
  const ctx = await portalAccess();
  if (!ctx?.staff) return { error: "Access denied." };
  if (!(await allowMutation(ctx.user.id)))
    return { error: "Too many changes. Try again in a minute." };
  try {
    const pid = ctx.staff.providerId;
    const kind = f.get("kind");
    if (kind === "profile") {
      if (ctx.staff.role !== "Manager")
        return { error: "Manager access required." };
      const v = z
        .object({
          name: z.string().trim().min(1).max(200),
          type: z.string().trim().min(1).max(100),
          area: z.string().trim().min(1).max(200),
        })
        .parse(Object.fromEntries(f));
      await db.update(s.provider).set(v).where(eq(s.provider.id, pid));
    } else if (kind === "closure") {
      if (ctx.staff.role !== "Manager")
        return { error: "Manager access required." };
      const date = z.string().date().parse(f.get("date"));
      await db
        .insert(s.closure)
        .values({ id: randomUUID(), providerId: pid, date })
        .onConflictDoNothing();
    } else if (kind === "availability") {
      const v = z
        .object({
          date: z.string().date(),
          capacity: z.coerce.number().int().min(0).max(1000),
        })
        .parse(Object.fromEntries(f));
      await db
        .insert(s.availability)
        .values({
          id: randomUUID(),
          providerId: pid,
          date: v.date,
          capacity: v.capacity,
          days: [],
        });
    } else {
      const id = z.string().min(1).parse(f.get("id"));
      const [a] = await db
        .select()
        .from(s.application)
        .where(
          and(eq(s.application.id, id), eq(s.application.providerId, pid)),
        );
      if (!a) return { error: "Application not found." };
      if (kind === "status") {
        const status = z
          .enum(["Applied", "Waitlisted", "Withdrawn", "Expired"])
          .parse(f.get("status"));
        await db.transaction(async (tx) => {
          await tx
            .update(s.application)
            .set({ status })
            .where(eq(s.application.id, id));
          await tx
            .insert(s.history)
            .values({
              id: randomUUID(),
              householdId: a.householdId,
              entity: "Provider application",
              action: status,
            });
        });
      } else if (kind === "offer") {
        const v = z
          .object({
            startDate: z.string().date(),
            deadline: z.string().datetime({ offset: true }),
            deposit: z.coerce.number().min(0).max(100000),
            fees: z.coerce.number().min(0).max(100000),
            terms: z.string().max(2000),
            contact: z.string().max(200),
            days: z.string(),
            monthly: z.coerce.number().positive().max(100000),
            start: z.string().regex(/^\d\d:\d\d$/),
            end: z.string().regex(/^\d\d:\d\d$/),
          })
          .parse(Object.fromEntries(f));
        const days = [...new Set(v.days.split(",").map((d) => d.trim()))];
        if (
          !days.length ||
          !days.every((d) =>
            ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(d),
          ) ||
          +new Date(v.deadline) <= Date.now() ||
          v.end <= v.start
        )
          return { error: "Invalid deadline or hours." };
        await db.transaction(async (tx) => {
          await tx
            .insert(s.offer)
            .values({
              ...v,
              id: randomUUID(),
              applicationId: id,
              deadline: new Date(v.deadline),
              monthly: Math.round(v.monthly * 100),
              deposit: Math.round(v.deposit * 100),
              fees: Math.round(v.fees * 100),
              days,
            });
          await tx
            .update(s.application)
            .set({ status: "Offer received" })
            .where(eq(s.application.id, id));
          await tx
            .insert(s.history)
            .values({
              id: randomUUID(),
              householdId: a.householdId,
              entity: "Provider offer",
              action: "Offer received",
            });
        });
      } else return { error: "Unknown action." };
      if (kind === "status" || kind === "offer")
        await enqueue(
          a.householdId,
          kind === "offer"
            ? "A provider issued a placement offer"
            : "Provider updated an application",
          kind + ":" + randomUUID(),
        );
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { error: "Unable to save. Check the fields." };
  }
}

export async function moderate(f: FormData) {
  const ctx = await portalAccess();
  if (ctx?.user.role !== "admin") return { error: "Access denied." };
  if (!(await allowMutation(ctx.user.id)))
    return { error: "Too many changes." };
  const v = z
    .object({
      id: z.string().min(1),
      status: z.enum(["Reviewed", "Dismissed", "Open"]),
    })
    .safeParse(Object.fromEntries(f));
  if (!v.success) return { error: "Invalid report." };
  await db.transaction(async (tx) => {
    const [r] = await tx
      .update(s.report)
      .set({ status: v.data.status })
      .where(eq(s.report.id, v.data.id))
      .returning();
    if (!r) throw Error("Report not found");
    await tx
      .insert(s.history)
      .values({
        id: randomUUID(),
        householdId: r.householdId,
        entity: "Report moderation",
        action: v.data.status,
      });
  });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function resolveDispute(f: FormData) {
  const ctx = await portalAccess();
  if (!ctx) return { error: "Sign in required." };
  if (process.env.NODE_ENV === "production")
    return { error: "Swap resolution requires regional approval." };
  if (!(await allowMutation(ctx.user.id)))
    return { error: "Too many changes." };
  const v = z
    .object({
      id: z.string().min(1),
      outcome: z.enum(["Return reserve", "Settle care"]),
      reason: z.string().trim().min(5).max(2000),
    })
    .safeParse(Object.fromEntries(f));
  if (!v.success) return { error: "Check the resolution fields." };
  try {
    await db.transaction(async (tx) => {
      const { sql } = await import("drizzle-orm");
      await tx.execute(
        sql`select id from dispute where id = ${v.data.id} for update`,
      );
      const [d] = await tx
        .select()
        .from(s.dispute)
        .where(eq(s.dispute.id, v.data.id));
      if (!d || d.status !== "Open") throw Error();
      const [r] = await tx.select().from(s.swap).where(eq(s.swap.id, d.swapId));
      const [c] = await tx
        .select()
        .from(s.circle)
        .where(eq(s.circle.id, r.circleId));
      const [m] = await tx
        .select()
        .from(s.member)
        .where(eq(s.member.userId, ctx.user.id));
      if (ctx.user.role !== "admin" && c.ownerId !== m?.householdId)
        throw Error();
      const [reserve] = await tx
        .select()
        .from(s.ledger)
        .where(eq(s.ledger.reference, r.id + ":reserve"));
      if (!reserve || !r.providerId || r.status !== "Disputed") throw Error();
      const units = reserve.reserved;
      if (v.data.outcome === "Return reserve") {
        await tx
          .insert(s.ledger)
          .values({
            id: randomUUID(),
            householdId: r.householdId,
            units,
            reserved: -units,
            reference: r.id + ":release",
          });
      } else {
        await tx.insert(s.ledger).values([
          {
            id: randomUUID(),
            householdId: r.householdId,
            units: 0,
            reserved: -units,
            reference: r.id + ":settle",
          },
          {
            id: randomUUID(),
            householdId: r.providerId,
            units,
            reserved: 0,
            reference: r.id + ":earn",
          },
        ]);
      }
      await tx
        .update(s.dispute)
        .set({ status: "Resolved", resolution: v.data.reason })
        .where(eq(s.dispute.id, d.id));
      await tx
        .update(s.swap)
        .set({
          status:
            v.data.outcome === "Return reserve" ? "Cancelled" : "Completed",
        })
        .where(eq(s.swap.id, r.id));
      await tx
        .insert(s.history)
        .values({
          id: randomUUID(),
          householdId: r.householdId,
          entity: "Dispute " + d.id,
          action: v.data.outcome,
        });
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { error: "Resolution unavailable or access denied." };
  }
}

export async function adminManage(f: FormData) {
  const ctx = await portalAccess();
  if (ctx?.user.role !== "admin") return { error: "Access denied." };
  if (!(await allowMutation(ctx.user.id)))
    return { error: "Too many changes." };
  const v = z
    .object({
      kind: z.enum(["provider", "staff", "user"]),
      name: z.string().trim().min(1).max(200),
      target: z.string().max(200),
      role: z.string().max(30),
    })
    .safeParse(Object.fromEntries(f));
  if (!v.success) return { error: "Check the fields." };
  try {
    await db.transaction(async (tx) => {
      const x = v.data;
      let target = "";
      if (x.kind === "provider") {
        target = randomUUID();
        await tx
          .insert(s.provider)
          .values({
            id: target,
            name: x.name,
            type: x.role || "Childcare centre",
            area: x.target || "Not specified",
          });
      } else if (x.kind === "staff") {
        const [u] = await tx
          .select()
          .from(s.user)
          .where(eq(s.user.email, x.name.toLowerCase()));
        const [p] = await tx
          .select()
          .from(s.provider)
          .where(eq(s.provider.id, x.target));
        if (
          !u ||
          !p ||
          !["Manager", "Staff"].includes(x.role) ||
          u.role === "admin"
        )
          throw Error();
        await tx
          .insert(s.staff)
          .values({ userId: u.id, providerId: p.id, role: x.role })
          .onConflictDoUpdate({
            target: [s.staff.userId, s.staff.providerId],
            set: { role: x.role },
          });
        await tx
          .update(s.user)
          .set({ role: "provider" })
          .where(eq(s.user.id, u.id));
        target = u.id + ":" + p.id;
      } else {
        const [u] = await tx
          .select()
          .from(s.user)
          .where(eq(s.user.id, x.target));
        if (
          !u ||
          u.id === ctx.user.id ||
          u.role === "admin" ||
          x.role !== "parent"
        )
          throw Error();
        await tx.delete(s.staff).where(eq(s.staff.userId, u.id));
        await tx
          .update(s.user)
          .set({ role: "parent" })
          .where(eq(s.user.id, u.id));
        target = u.id;
      }
      await tx
        .insert(s.auditLog)
        .values({
          id: randomUUID(),
          actorId: ctx.user.id,
          action: x.kind,
          target,
          detail: x.kind === "staff" ? x.role : "Updated",
        });
    });
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch {
    return { error: "Unable to update. Check the account and provider." };
  }
}
