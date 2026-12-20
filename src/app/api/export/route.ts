import { db } from "@/db";
import * as s from "@/db/schema";
import { context } from "@/lib/data";
import { eq, inArray } from "drizzle-orm";
export async function GET() {
  const ctx = await context();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  const id = ctx.house.id;
  const [
    children,
    applications,
    arrangements,
    credits,
    notifications,
    history,
    reports,
  ] = await Promise.all([
    db.select().from(s.child).where(eq(s.child.householdId, id)),
    db.select().from(s.application).where(eq(s.application.householdId, id)),
    db.select().from(s.arrangement).where(eq(s.arrangement.householdId, id)),
    db.select().from(s.ledger).where(eq(s.ledger.householdId, id)),
    db.select().from(s.notification).where(eq(s.notification.householdId, id)),
    db.select().from(s.history).where(eq(s.history.householdId, id)),
    db.select().from(s.report).where(eq(s.report.householdId, id)),
  ]);
  const offers = applications.length
    ? await db
        .select()
        .from(s.offer)
        .where(
          inArray(
            s.offer.applicationId,
            applications.map((a) => a.id),
          ),
        )
    : [];
  const messages = await db
    .select()
    .from(s.message)
    .where(eq(s.message.householdId, id));
  const responses = offers.length
    ? await db
        .select()
        .from(s.response)
        .where(
          inArray(
            s.response.offerId,
            offers.map((o) => o.id),
          ),
        )
    : [];
  const requests = await db
    .select()
    .from(s.swap)
    .where(eq(s.swap.householdId, id));
  const proposals = await db
    .select()
    .from(s.proposal)
    .where(eq(s.proposal.householdId, id));
  const memberships = await db
    .select()
    .from(s.circleMember)
    .where(eq(s.circleMember.householdId, id));
  const documents = applications.length
    ? await db
        .select()
        .from(s.document)
        .where(
          inArray(
            s.document.applicationId,
            applications.map((a) => a.id),
          ),
        )
    : [];
  const contacts = applications.length
    ? await db
        .select()
        .from(s.contact)
        .where(
          inArray(
            s.contact.applicationId,
            applications.map((a) => a.id),
          ),
        )
    : [];
  const user = [
    { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email },
  ];
  return new Response(
    JSON.stringify(
      {
        user,
        household: ctx.house,
        children,
        applications,
        offers,
        responses,
        arrangements,
        credits,
        notifications,
        history,
        reports,
        messages,
        requests,
        proposals,
        memberships,
        documents,
        contacts,
      },
      null,
      2,
    ),
    {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": "attachment; filename=household-export.json",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
