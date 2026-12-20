"use server";
import { db } from "@/db";
import * as s from "@/db/schema";
import { randomUUID } from "crypto";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { context } from "./data";
import { enqueue } from "./events";
import { canTransition, creditUnits, validInvitation } from "./planning";
import { allowMutation } from "./rate-limit";
const uuid = () => randomUUID();
const text = z.string().trim().min(1).max(200);
const dayList = z
  .string()
  .transform((v) => [...new Set(v.split(",").map((d) => d.trim()))])
  .refine(
    (v) =>
      v.length > 0 &&
      v.every((d) =>
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(d),
      ),
  );
export async function mutate(
  form: FormData,
): Promise<{ error?: string; ok?: boolean; token?: string }> {
  const ctx = await context();
  if (!ctx) return { error: "Sign in to make changes." };
  if (!(await allowMutation(ctx.user.id)))
    return { error: "Too many changes. Try again in a minute." };
  const hid = ctx.house.id;
  try {
    const kind = form.get("kind");
    if (kind === "editChild") {
      const v = z
        .object({
          id: text,
          name: text,
          age: z.coerce.number().int().min(0).max(18),
          startDate: z.string().date(),
          budget: z.coerce.number().min(0).max(100000),
          start: z.string().time({ precision: -1 }),
          end: z.string().time({ precision: -1 }),
          days: dayList,
          careType: text,
          travel: z.string().max(200),
        })
        .parse(Object.fromEntries(form));
      if (v.end <= v.start)
        return { error: "End time must follow start time." };
      const { id, ...values } = v;
      const rows = await db
        .update(s.child)
        .set({ ...values, budget: Math.round(v.budget * 100) })
        .where(and(eq(s.child.id, id), eq(s.child.householdId, hid)))
        .returning();
      if (!rows.length) return { error: "Child not found." };
    } else if (kind === "document" || kind === "contact") {
      const id = text.parse(form.get("id"));
      const [a] = await db
        .select()
        .from(s.application)
        .where(
          and(eq(s.application.id, id), eq(s.application.householdId, hid)),
        );
      if (!a) return { error: "Application not found." };
      if (kind === "contact") {
        const note = z.string().trim().min(3).max(2000).parse(form.get("note"));
        await db
          .insert(s.contact)
          .values({ id: uuid(), applicationId: id, note });
      } else {
        const file = form.get("file");
        if (
          !(file instanceof File) ||
          file.size > 2 * 1024 * 1024 ||
          file.size === 0
        )
          return { error: "Choose a file up to 2 MB." };
        const bytes = Buffer.from(await file.arrayBuffer());
        const mime =
          bytes.subarray(0, 5).toString() === "%PDF-"
            ? "application/pdf"
            : bytes
                  .subarray(0, 8)
                  .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
              ? "image/png"
              : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
                ? "image/jpeg"
                : null;
        if (!mime)
          return { error: "Only PDF, PNG and JPEG files are supported." };
        await db
          .insert(s.document)
          .values({
            id: uuid(),
            applicationId: id,
            name: file.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 150),
            mime,
            content: bytes.toString("base64"),
          });
      }
    } else if (kind === "editApplication") {
      const v = z
        .object({
          id: text,
          applied: z.string().date(),
          position: z.string(),
          confirmed: z.string(),
          deposit: z.coerce.number().min(0).max(100000),
          depositStatus: z.enum(["Unpaid", "Paid", "Refunded"]),
          refundable: z.string(),
          followUp: z.string(),
          expected: z.string(),
          notes: z.string().max(4000),
        })
        .parse(Object.fromEntries(form));
      const position = v.position ? Number(v.position) : null;
      if (
        position !== null &&
        (!Number.isInteger(position) || position < 1 || !v.confirmed)
      )
        return {
          error:
            "A queue position needs a positive number and confirmation date.",
        };
      const rows = await db
        .update(s.application)
        .set({
          applied: v.applied,
          position,
          confirmed: v.confirmed || null,
          deposit: Math.round(v.deposit * 100),
          depositStatus: v.depositStatus,
          refundable: v.refundable === "yes",
          followUp: v.followUp || null,
          expected: v.expected || null,
          notes: v.notes,
        })
        .where(
          and(eq(s.application.id, v.id), eq(s.application.householdId, hid)),
        )
        .returning();
      if (!rows.length) return { error: "Application not found." };
      await db
        .insert(s.history)
        .values({
          id: uuid(),
          householdId: hid,
          entity: "Application",
          action: "Details updated",
        });
    } else if (kind === "bulkArchive") {
      const ids = z.array(text).min(1).max(100).parse(form.getAll("ids"));
      const { inArray } = await import("drizzle-orm");
      await db
        .update(s.application)
        .set({ archived: true })
        .where(
          and(
            eq(s.application.householdId, hid),
            inArray(s.application.id, ids),
          ),
        );
    } else if (kind === "application") {
      const v = z
        .object({
          provider: z.string().max(200),
          providerId: z.string(),
          type: text,
          child: text,
        })
        .parse(Object.fromEntries(form));
      if (!v.providerId && !v.provider.trim())
        return {
          error: "Enter a provider name or select a registered provider.",
        };
      const [c] = await db
        .select()
        .from(s.child)
        .where(and(eq(s.child.id, v.child), eq(s.child.householdId, hid)));
      if (!c) return { error: "Child not found." };
      await db.transaction(async (tx) => {
        const pid = v.providerId || uuid();
        if (v.providerId) {
          const [p] = await tx
            .select()
            .from(s.provider)
            .where(eq(s.provider.id, pid));
          if (!p) throw Error();
        } else
          await tx
            .insert(s.provider)
            .values({
              id: pid,
              name: v.provider,
              type: v.type,
              area: "Not specified",
            });
        await tx
          .insert(s.application)
          .values({
            id: uuid(),
            householdId: hid,
            childId: c.id,
            providerId: pid,
            applied: new Date().toISOString().slice(0, 10),
            status: "Applied",
          });
        await tx
          .insert(s.history)
          .values({
            id: uuid(),
            householdId: hid,
            entity: v.provider || "Registered provider",
            action: "Application submitted",
          });
      });
    } else if (kind === "child") {
      const v = z
        .object({
          name: text,
          age: z.coerce.number().int().min(0).max(18),
          startDate: z.string().date(),
          budget: z.coerce.number().min(0).max(100000),
          start: z.string().time({ precision: -1 }),
          end: z.string().time({ precision: -1 }),
          days: dayList,
          careType: text,
          travel: z.string().max(200),
        })
        .parse(Object.fromEntries(form));
      if (v.end <= v.start)
        return { error: "End time must follow start time." };
      await db
        .insert(s.child)
        .values({
          ...v,
          id: uuid(),
          householdId: hid,
          budget: Math.round(v.budget * 100),
        });
    } else if (kind === "decision") {
      const v = z
        .object({
          id: text,
          decision: z.enum(["Accepted", "Declined", "Clarification requested"]),
          channel: z.enum(["Platform", "External record"]),
        })
        .parse(Object.fromEntries(form));
      const [o] = await db
        .select()
        .from(s.offer)
        .innerJoin(s.application, eq(s.offer.applicationId, s.application.id))
        .where(and(eq(s.offer.id, v.id), eq(s.application.householdId, hid)));
      if (!o || o.offer.status !== "Pending" || +o.offer.deadline <= Date.now())
        return { error: "Offer unavailable or expired." };
      await db.transaction(async (tx) => {
        const [staff] = await tx
          .select()
          .from(s.staff)
          .where(eq(s.staff.providerId, o.application.providerId));
        if (v.channel === "Platform" && !staff)
          throw Error("Provider is not registered.");
        const changed = await tx
          .update(s.offer)
          .set({
            status:
              v.decision === "Clarification requested" ? "Pending" : v.decision,
          })
          .where(and(eq(s.offer.id, v.id), eq(s.offer.status, "Pending")))
          .returning();
        if (!changed.length) throw Error("Offer already updated.");
        if (v.decision === "Accepted" || v.decision === "Declined")
          await tx
            .update(s.application)
            .set({ status: v.decision })
            .where(eq(s.application.id, o.application.id));
        await tx
          .insert(s.response)
          .values({
            id: uuid(),
            offerId: v.id,
            decision: v.decision,
            channel: v.channel,
          });
        await tx
          .insert(s.history)
          .values({
            id: uuid(),
            householdId: hid,
            entity: "Placement offer",
            action: v.decision + " · " + v.channel,
          });
      });
    } else if (kind === "status") {
      const v = z
        .object({
          id: text,
          status: z.enum([
            "Researching",
            "Applied",
            "Waitlisted",
            "Offer received",
            "Accepted",
            "Declined",
            "Withdrawn",
            "Expired",
          ]),
        })
        .parse(Object.fromEntries(form));
      const rows = await db
        .update(s.application)
        .set({ status: v.status })
        .where(
          and(eq(s.application.id, v.id), eq(s.application.householdId, hid)),
        )
        .returning();
      if (!rows.length) return { error: "Application not found." };
      await db
        .insert(s.history)
        .values({
          id: uuid(),
          householdId: hid,
          entity: "Application",
          action: v.status,
        });
    } else if (kind === "restore") {
      const id = text.parse(form.get("id"));
      const rows = await db
        .update(s.application)
        .set({ archived: false })
        .where(
          and(eq(s.application.id, id), eq(s.application.householdId, hid)),
        )
        .returning();
      if (!rows.length) return { error: "Application not found." };
    } else if (kind === "archive") {
      const id = text.parse(form.get("id"));
      const rows = await db
        .update(s.application)
        .set({ archived: true })
        .where(
          and(eq(s.application.id, id), eq(s.application.householdId, hid)),
        )
        .returning();
      if (!rows.length) return { error: "Application not found." };
    } else if (kind === "arrangement") {
      const v = z
        .object({
          child: text,
          provider: text,
          startDate: z.string().date(),
          start: z.string().regex(/^\d\d:\d\d$/),
          end: z.string().regex(/^\d\d:\d\d$/),
          days: text,
        })
        .parse(Object.fromEntries(form));
      const days = v.days.split(",").map((d) => d.trim());
      const [c] = await db
        .select()
        .from(s.child)
        .where(and(eq(s.child.id, v.child), eq(s.child.householdId, hid)));
      const [p] = await db
        .select()
        .from(s.provider)
        .where(eq(s.provider.id, v.provider));
      if (
        !c ||
        !p ||
        v.end <= v.start ||
        !days.every((d) =>
          ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(d),
        )
      )
        return { error: "Invalid arrangement." };
      await db
        .insert(s.arrangement)
        .values({
          id: uuid(),
          householdId: hid,
          childId: c.id,
          providerId: p.id,
          startDate: v.startDate,
          start: v.start,
          end: v.end,
          days,
          timezone: ctx.house.timezone,
        });
    } else if (kind === "external") {
      const v = z
        .object({
          id: text,
          startDate: z.string().date(),
          deadline: z.string().datetime({ offset: true }),
          monthly: z.coerce.number().min(0).max(100000),
          deposit: z.coerce.number().min(0).max(100000),
          fees: z.coerce.number().min(0).max(100000),
          terms: z.string().max(2000),
          contact: z.string().max(200),
          days: text,
          start: z.string().regex(/^\d\d:\d\d$/),
          end: z.string().regex(/^\d\d:\d\d$/),
        })
        .parse(Object.fromEntries(form));
      const days = v.days.split(",").map((d) => d.trim());
      if (
        !days.every((d) =>
          ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(d),
        ) ||
        v.end <= v.start
      )
        return { error: "Check offered days and hours." };
      const [a] = await db
        .select()
        .from(s.application)
        .where(
          and(eq(s.application.id, v.id), eq(s.application.householdId, hid)),
        );
      if (!a) return { error: "Application not found." };
      await db.transaction(async (tx) => {
        await tx
          .insert(s.offer)
          .values({
            ...v,
            id: uuid(),
            applicationId: a.id,
            days,
            deadline: new Date(v.deadline),
            monthly: Math.round(v.monthly * 100),
            deposit: Math.round(v.deposit * 100),
            fees: Math.round(v.fees * 100),
            status: +new Date(v.deadline) <= Date.now() ? "Expired" : "Pending",
          });
        await tx
          .update(s.application)
          .set({ status: "Offer received" })
          .where(eq(s.application.id, a.id));
        await tx
          .insert(s.history)
          .values({
            id: uuid(),
            householdId: hid,
            entity: "External offer",
            action: "Offer recorded",
          });
      });
    } else if (kind === "circle") {
      const v = z
        .object({
          name: text,
          area: text,
          rules: z.string().trim().min(5).max(2000),
        })
        .parse(Object.fromEntries(form));
      await db.transaction(async (tx) => {
        const id = uuid();
        await tx.insert(s.circle).values({ ...v, id, ownerId: hid });
        await tx
          .insert(s.circleMember)
          .values({ circleId: id, householdId: hid });
      });
    } else if (kind === "invite") {
      const id = text.parse(form.get("id"));
      const [c] = await db
        .select()
        .from(s.circle)
        .where(and(eq(s.circle.id, id), eq(s.circle.ownerId, hid)));
      if (!c)
        return { error: "Only circle administrators can invite members." };
      const token = uuid();
      await db
        .insert(s.invitation)
        .values({
          id: uuid(),
          circleId: id,
          token,
          expires: new Date(Date.now() + 86400000),
        });
      return { ok: true, token };
    } else if (kind === "join") {
      const token = text.parse(form.get("token"));
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`select id from invitation where token = ${token} for update`,
        );
        const [inv] = await tx
          .select()
          .from(s.invitation)
          .where(eq(s.invitation.token, token));
        if (!inv || !validInvitation(inv.expires, inv.used, Date.now()))
          throw Error();
        const [prior] = await tx
          .select()
          .from(s.membershipRequest)
          .where(
            and(
              eq(s.membershipRequest.circleId, inv.circleId),
              eq(s.membershipRequest.householdId, hid),
            ),
          );
        if (prior) throw Error();
        await tx
          .insert(s.membershipRequest)
          .values({
            id: uuid(),
            circleId: inv.circleId,
            householdId: hid,
            status: "Pending",
          });
        await tx
          .update(s.invitation)
          .set({ used: true })
          .where(eq(s.invitation.id, inv.id));
      });
    } else if (kind === "membership") {
      const v = z
        .object({
          circle: text,
          household: text,
          operation: z.enum([
            "Approve",
            "Reject",
            "Remove",
            "Block",
            "Leave",
            "Transfer",
          ]),
        })
        .parse(Object.fromEntries(form));
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`select id from circle where id = ${v.circle} for update`,
        );
        const [c] = await tx
          .select()
          .from(s.circle)
          .where(eq(s.circle.id, v.circle));
        if (!c) throw Error();
        if (v.operation === "Leave") {
          if (v.household !== hid || c.ownerId === hid) throw Error();
        } else if (c.ownerId !== hid || v.household === hid) throw Error();
        if (v.operation === "Transfer") {
          const [target] = await tx
            .select()
            .from(s.circleMember)
            .where(
              and(
                eq(s.circleMember.circleId, v.circle),
                eq(s.circleMember.householdId, v.household),
              ),
            );
          if (!target) throw Error();
          await tx
            .update(s.circle)
            .set({ ownerId: v.household })
            .where(eq(s.circle.id, v.circle));
        } else if (v.operation === "Approve" || v.operation === "Reject") {
          const [r] = await tx
            .select()
            .from(s.membershipRequest)
            .where(
              and(
                eq(s.membershipRequest.circleId, v.circle),
                eq(s.membershipRequest.householdId, v.household),
              ),
            );
          if (!r || r.status !== "Pending") throw Error();
          await tx
            .update(s.membershipRequest)
            .set({
              status: v.operation === "Approve" ? "Approved" : "Rejected",
            })
            .where(eq(s.membershipRequest.id, r.id));
          if (v.operation === "Approve")
            await tx
              .insert(s.circleMember)
              .values({ circleId: v.circle, householdId: v.household });
        } else {
          await tx
            .delete(s.circleMember)
            .where(
              and(
                eq(s.circleMember.circleId, v.circle),
                eq(s.circleMember.householdId, v.household),
              ),
            );
          if (v.operation === "Block")
            await tx
              .insert(s.membershipRequest)
              .values({
                id: uuid(),
                circleId: v.circle,
                householdId: v.household,
                status: "Blocked",
              })
              .onConflictDoUpdate({
                target: [
                  s.membershipRequest.circleId,
                  s.membershipRequest.householdId,
                ],
                set: { status: "Blocked" },
              });
        }
        await tx
          .insert(s.history)
          .values({
            id: uuid(),
            householdId: hid,
            entity: c.name,
            action: "Membership " + v.operation,
          });
      });
    } else if (kind === "message") {
      const v = z
        .object({ id: text, body: z.string().trim().min(1).max(2000) })
        .parse(Object.fromEntries(form));
      const [r] = await db.select().from(s.swap).where(eq(s.swap.id, v.id));
      if (
        !r ||
        ![r.householdId, r.providerId].includes(hid) ||
        !["Confirmed", "Completion requested", "Completed"].includes(r.status)
      )
        return { error: "Conversation unavailable." };
      await db
        .insert(s.message)
        .values({ id: uuid(), swapId: r.id, householdId: hid, body: v.body });
    } else if (kind === "report") {
      const v = z
        .object({ subject: text, detail: z.string().trim().min(5).max(2000) })
        .parse(Object.fromEntries(form));
      await db.insert(s.report).values({ ...v, id: uuid(), householdId: hid });
    } else if (kind === "adjustCredit") {
      const v = z
        .object({
          circle: text,
          household: text,
          units: z.coerce.number().int().min(-400).max(400),
          reason: z.string().trim().min(5).max(1000),
          reference: z.string().uuid(),
        })
        .parse(Object.fromEntries(form));
      if (!v.units) return { error: "Enter a nonzero adjustment." };
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`select id from household where id = ${v.household} for update`,
        );
        const [c] = await tx
          .select()
          .from(s.circle)
          .where(and(eq(s.circle.id, v.circle), eq(s.circle.ownerId, hid)));
        const [m] = await tx
          .select()
          .from(s.circleMember)
          .where(
            and(
              eq(s.circleMember.circleId, v.circle),
              eq(s.circleMember.householdId, v.household),
            ),
          );
        if (!c || !m) throw Error();
        const entries = await tx
          .select()
          .from(s.ledger)
          .where(eq(s.ledger.householdId, v.household));
        if (entries.reduce((n, e) => n + e.units, 0) + v.units < 0)
          throw Error();
        await tx
          .insert(s.ledger)
          .values({
            id: uuid(),
            householdId: v.household,
            units: v.units,
            reserved: 0,
            reference: "adjust:" + v.reference,
          });
        await tx
          .insert(s.history)
          .values({
            id: uuid(),
            householdId: v.household,
            entity: "Credit adjustment by " + ctx.user.id,
            action: v.reason,
          });
      });
    } else if (kind === "emailPreference") {
      await db
        .update(s.user)
        .set({ emailNotifications: form.get("enabled") === "yes" })
        .where(eq(s.user.id, ctx.user.id));
    } else if (kind === "settings") {
      const v = z
        .object({
          name: text,
          timezone: z.enum([
            "America/Toronto",
            "America/Vancouver",
            "America/New_York",
            "America/Los_Angeles",
            "Europe/London",
          ]),
          currency: z.enum(["CAD", "USD", "GBP"]),
        })
        .parse(Object.fromEntries(form));
      await db.update(s.household).set(v).where(eq(s.household.id, hid));
    } else if (kind === "swap") {
      if (process.env.NODE_ENV === "production")
        return { error: "Swaps require regional approval." };
      const v = z
        .object({
          circle: text,
          start: z.string().datetime(),
          minutes: z.coerce.number().int().min(15).max(720),
          reason: text,
          area: text,
          requirements: z.string().max(1000),
          children: z.coerce.number().int().min(1).max(5),
          mode: z.enum(["Draft", "Open"]),
          consent: z.literal("yes"),
        })
        .parse(Object.fromEntries(form));
      const [membership] = await db
        .select()
        .from(s.circleMember)
        .where(
          and(
            eq(s.circleMember.circleId, v.circle),
            eq(s.circleMember.householdId, hid),
          ),
        );
      if (!membership || +new Date(v.start) <= Date.now())
        return { error: "Invalid circle or start time." };
      await db
        .insert(s.swap)
        .values({
          id: uuid(),
          circleId: v.circle,
          householdId: hid,
          start: new Date(v.start),
          end: new Date(+new Date(v.start) + v.minutes * 60000),
          children: v.children,
          area: v.area,
          requirements: v.requirements,
          consent: true,
          expires: new Date(v.start),
          reason: v.reason,
          status: v.mode,
        });
    } else if (kind === "publish" || kind === "dispute") {
      if (process.env.NODE_ENV === "production")
        return { error: "Swaps require regional approval." };
      const id = text.parse(form.get("id"));
      await db.transaction(async (tx) => {
        await tx.execute(sql`select id from swap where id = ${id} for update`);
        const [r] = await tx.select().from(s.swap).where(eq(s.swap.id, id));
        if (!r) throw Error();
        if (kind === "publish") {
          if (
            r.householdId !== hid ||
            r.status !== "Draft" ||
            +r.start <= Date.now()
          )
            throw Error();
          await tx
            .update(s.swap)
            .set({ status: "Open" })
            .where(eq(s.swap.id, id));
        } else {
          const reason = z
            .string()
            .trim()
            .min(5)
            .max(2000)
            .parse(form.get("reason"));
          if (
            ![r.householdId, r.providerId].includes(hid) ||
            !["Confirmed", "In progress", "Completion requested"].includes(
              r.status,
            )
          )
            throw Error();
          await tx
            .insert(s.dispute)
            .values({
              id: uuid(),
              swapId: id,
              openedBy: hid,
              reason,
              status: "Open",
            });
          await tx
            .update(s.swap)
            .set({ status: "Disputed" })
            .where(eq(s.swap.id, id));
        }
      });
    } else if (
      kind === "propose" ||
      kind === "confirm" ||
      kind === "complete" ||
      kind === "cancel"
    ) {
      if (process.env.NODE_ENV === "production")
        return { error: "Swaps require regional approval." };
      const id = text.parse(form.get("id"));
      await db.transaction(async (tx) => {
        await tx.execute(sql`select id from swap where id = ${id} for update`);
        const [r] = await tx.select().from(s.swap).where(eq(s.swap.id, id));
        if (!r) throw Error();
        const [m] = await tx
          .select()
          .from(s.circleMember)
          .where(
            and(
              eq(s.circleMember.circleId, r.circleId),
              eq(s.circleMember.householdId, hid),
            ),
          );
        if (!m) throw Error();
        if (kind === "propose") {
          if (
            r.householdId === hid ||
            !r.consent ||
            !canTransition(r.status, "Offer received") ||
            r.status !== "Open" ||
            +r.start <= Date.now()
          )
            throw Error();
          await tx
            .insert(s.proposal)
            .values({
              id: uuid(),
              swapId: id,
              householdId: hid,
              status: "Offered",
              message: "Available",
            });
          await tx
            .update(s.swap)
            .set({ status: "Offer received" })
            .where(eq(s.swap.id, id));
        } else if (kind === "confirm") {
          if (
            r.householdId !== hid ||
            !canTransition(r.status, "Confirmed") ||
            +r.start <= Date.now()
          )
            throw Error();
          const [p] = await tx
            .select()
            .from(s.proposal)
            .where(eq(s.proposal.swapId, id));
          if (!p) throw Error();
          await tx.execute(
            sql`select id from household where id in (${hid}, ${p.householdId}) order by id for update`,
          );
          const bookings = await tx.select().from(s.swap);
          if (
            bookings.some(
              (b) =>
                b.id !== id &&
                ["Confirmed", "Completion requested", "In progress"].includes(
                  b.status,
                ) &&
                +b.start < +r.end &&
                +b.end > +r.start &&
                [b.householdId, b.providerId].some(
                  (h) => h === hid || h === p.householdId,
                ),
            )
          )
            throw Error();
          const units = creditUnits(Math.ceil((+r.end - +r.start) / 60000));

          const entries = await tx
            .select()
            .from(s.ledger)
            .where(eq(s.ledger.householdId, hid));
          if (entries.reduce((n, e) => n + e.units, 0) < units) throw Error();
          await tx
            .insert(s.ledger)
            .values({
              id: uuid(),
              householdId: hid,
              units: -units,
              reserved: units,
              reference: id + ":reserve",
            });
          await tx
            .update(s.swap)
            .set({ status: "Confirmed", providerId: p.householdId })
            .where(eq(s.swap.id, id));
        } else if (kind === "cancel") {
          if (
            r.householdId !== hid ||
            !["Open", "Offer received", "Confirmed"].includes(r.status)
          )
            throw Error();
          if (r.status === "Confirmed") {
            const [reserve] = await tx
              .select()
              .from(s.ledger)
              .where(eq(s.ledger.reference, id + ":reserve"));
            if (!reserve) throw Error();
            await tx
              .insert(s.ledger)
              .values({
                id: uuid(),
                householdId: hid,
                units: -reserve.units,
                reserved: -reserve.reserved,
                reference: id + ":release",
              });
          }
          await tx
            .update(s.swap)
            .set({ status: "Cancelled" })
            .where(eq(s.swap.id, id));
        } else {
          if (
            !["Confirmed", "Completion requested"].includes(r.status) ||
            ![r.householdId, r.providerId].includes(hid) ||
            +r.end > Date.now()
          )
            throw Error();
          if (r.status === "Confirmed") {
            if (hid !== r.householdId) throw Error();
            await tx
              .update(s.swap)
              .set({ status: "Completion requested" })
              .where(eq(s.swap.id, id));
          } else {
            if (hid !== r.providerId) throw Error();
            const [reserve] = await tx
              .select()
              .from(s.ledger)
              .where(eq(s.ledger.reference, id + ":reserve"));
            if (!reserve) throw Error();
            await tx.insert(s.ledger).values([
              {
                id: uuid(),
                householdId: r.householdId,
                units: 0,
                reserved: -reserve.reserved,
                reference: id + ":settle",
              },
              {
                id: uuid(),
                householdId: hid,
                units: reserve.reserved,
                reserved: 0,
                reference: id + ":earn",
              },
            ]);
            await tx
              .update(s.swap)
              .set({ status: "Completed" })
              .where(eq(s.swap.id, id));
          }
        }
      });
    } else return { error: "Unknown action." };
    const eventNames: Record<string, string> = {
      decision: "Placement response recorded",
      swap: "Backup request created",
      propose: "Care offer received",
      confirm: "Care arrangement confirmed",
      cancel: "Care arrangement cancelled",
      complete: "Care completion updated",
      join: "Membership request submitted",
      membership: "Circle membership updated",
      dispute: "Care arrangement disputed",
    };
    if (typeof kind === "string" && eventNames[kind]) {
      await enqueue(hid, eventNames[kind], kind + ":" + uuid());
      if (
        ["propose", "confirm", "cancel", "complete", "dispute"].includes(kind)
      ) {
        const [r] = await db
          .select()
          .from(s.swap)
          .where(eq(s.swap.id, String(form.get("id"))));
        if (r)
          for (const recipient of new Set(
            [r.householdId, r.providerId].filter(
              (v): v is string => !!v && v !== hid,
            ),
          ))
            await enqueue(recipient, eventNames[kind], kind + ":" + uuid());
      }
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return {
      error:
        e instanceof z.ZodError
          ? "Check the form fields."
          : "Unable to save changes.",
    };
  }
}
export async function onboard(form: FormData) {
  const { getAuth } = await import("./auth");
  const { headers } = await import("next/headers");
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return { error: "Sign in first." };
  const name = text.safeParse(form.get("name"));
  if (!name.success) return { error: "Enter a household name." };
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from "user" where id = ${session.user.id} for update`,
    );
    const [existing] = await tx
      .select()
      .from(s.member)
      .where(eq(s.member.userId, session.user.id));
    if (existing) return;
    const id = uuid();
    await tx.insert(s.household).values({ id, name: name.data });
    await tx
      .insert(s.member)
      .values({ userId: session.user.id, householdId: id });
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteAccount(form: FormData) {
  const { getAuth } = await import("./auth");
  const { headers } = await import("next/headers");
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return { error: "Sign in first." };
  if (form.get("confirm") !== "DELETE")
    return { error: "Type DELETE to confirm." };
  try {
    await getAuth().api.verifyPassword({
      headers: h,
      body: { password: String(form.get("password") || "") },
    });
    const uid = session.user.id;
    const { inArray, or } = await import("drizzle-orm");
    await db.transaction(async (tx) => {
      await tx.execute(sql`select id from "user" where id = ${uid} for update`);
      const [u] = await tx.select().from(s.user).where(eq(s.user.id, uid));
      const staff = await tx
        .select()
        .from(s.staff)
        .where(eq(s.staff.userId, uid));
      if (!u || u.role !== "parent" || staff.length)
        throw Error("Transfer organization access first.");
      const memberships = await tx
        .select()
        .from(s.member)
        .where(eq(s.member.userId, uid));
      for (const m of memberships) {
        const others = await tx
          .select()
          .from(s.member)
          .where(eq(s.member.householdId, m.householdId));
        if (others.length > 1) continue;
        const owned = await tx
          .select()
          .from(s.circle)
          .where(eq(s.circle.ownerId, m.householdId));
        if (owned.length) {
          const members = await tx
            .select()
            .from(s.circleMember)
            .where(
              inArray(
                s.circleMember.circleId,
                owned.map((c) => c.id),
              ),
            );
          if (members.some((x) => x.householdId !== m.householdId))
            throw Error("Transfer circle ownership before deleting.");
        }
        const swaps = await tx
          .select()
          .from(s.swap)
          .where(
            or(
              eq(s.swap.householdId, m.householdId),
              eq(s.swap.providerId, m.householdId),
            ),
          );
        if (
          swaps.some((r) =>
            [
              "Confirmed",
              "In progress",
              "Completion requested",
              "Disputed",
            ].includes(r.status),
          )
        )
          throw Error("Resolve active care arrangements first.");
        const apps = await tx
          .select()
          .from(s.application)
          .where(eq(s.application.householdId, m.householdId));
        if (apps.length) {
          const offers = await tx
            .select()
            .from(s.offer)
            .where(
              inArray(
                s.offer.applicationId,
                apps.map((a) => a.id),
              ),
            );
          if (offers.length)
            await tx.delete(s.response).where(
              inArray(
                s.response.offerId,
                offers.map((o) => o.id),
              ),
            );
          await tx.delete(s.offer).where(
            inArray(
              s.offer.applicationId,
              apps.map((a) => a.id),
            ),
          );
          await tx.delete(s.document).where(
            inArray(
              s.document.applicationId,
              apps.map((a) => a.id),
            ),
          );
          await tx.delete(s.contact).where(
            inArray(
              s.contact.applicationId,
              apps.map((a) => a.id),
            ),
          );
          await tx
            .delete(s.application)
            .where(eq(s.application.householdId, m.householdId));
        }
        await tx
          .delete(s.arrangement)
          .where(eq(s.arrangement.householdId, m.householdId));
        await tx.delete(s.child).where(eq(s.child.householdId, m.householdId));
        await tx
          .delete(s.message)
          .where(eq(s.message.householdId, m.householdId));
        await tx
          .delete(s.circleMember)
          .where(eq(s.circleMember.householdId, m.householdId));
        await tx
          .delete(s.notification)
          .where(eq(s.notification.householdId, m.householdId));
        await tx
          .delete(s.report)
          .where(eq(s.report.householdId, m.householdId));
        await tx
          .delete(s.history)
          .where(eq(s.history.householdId, m.householdId));
        for (const r of swaps)
          if (r.householdId === m.householdId)
            await tx
              .update(s.swap)
              .set({
                reason: "Removed",
                requirements: "",
                area: "Removed",
                status: ["Open", "Draft", "Offer received"].includes(r.status)
                  ? "Cancelled"
                  : r.status,
              })
              .where(eq(s.swap.id, r.id));
        await tx
          .update(s.household)
          .set({ name: "Deleted household" })
          .where(eq(s.household.id, m.householdId));
      }
      await tx.delete(s.emailDelivery).where(eq(s.emailDelivery.userId, uid));
      await tx.delete(s.member).where(eq(s.member.userId, uid));
      await tx.delete(s.user).where(eq(s.user.id, uid));
    });
    return { ok: true };
  } catch (e) {
    return {
      error:
        e instanceof Error &&
        [
          "Transfer circle ownership before deleting.",
          "Resolve active care arrangements first.",
          "Transfer organization access first.",
        ].includes(e.message)
          ? e.message
          : "Unable to delete account. Check your password and active arrangements.",
    };
  }
}
