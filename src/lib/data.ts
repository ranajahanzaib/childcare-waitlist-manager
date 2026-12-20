import { db } from "@/db";
import * as s from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { getAuth } from "./auth";
export async function context() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const [m] = await db
    .select()
    .from(s.member)
    .where(eq(s.member.userId, session.user.id));
  if (!m) return null;
  const [house] = await db
    .select()
    .from(s.household)
    .where(eq(s.household.id, m.householdId));
  return { user: session.user, house };
}
export async function workspace() {
  let ctx = await context();
  if (
    !ctx &&
    process.env.NODE_ENV !== "production" &&
    process.env.DEMO_ENABLED !== "false"
  ) {
    const [house] = await db
      .select()
      .from(s.household)
      .where(eq(s.household.id, "h0"));
    const [user] = await db
      .select()
      .from(s.user)
      .where(eq(s.user.email, "parent@waitlist.local"));
    if (house && user)
      ctx = { house, user } as NonNullable<Awaited<ReturnType<typeof context>>>;
  }
  if (!ctx) return null;
  const hid = ctx.house.id;
  const [children, apps, providers, events, credits, members] =
    await Promise.all([
      db.select().from(s.child).where(eq(s.child.householdId, hid)),
      db.select().from(s.application).where(eq(s.application.householdId, hid)),
      db.select().from(s.provider),
      db.select().from(s.history).where(eq(s.history.householdId, hid)),
      db.select().from(s.ledger).where(eq(s.ledger.householdId, hid)),
      db
        .select()
        .from(s.circleMember)
        .where(eq(s.circleMember.householdId, hid)),
    ]);
  const offers = apps.length
    ? await db
        .select()
        .from(s.offer)
        .where(
          inArray(
            s.offer.applicationId,
            apps.map((a) => a.id),
          ),
        )
    : [];
  const circleIds = members.map((m) => m.circleId);
  const circles = circleIds.length
    ? await db.select().from(s.circle).where(inArray(s.circle.id, circleIds))
    : [];
  const swaps = circleIds.length
    ? await db.select().from(s.swap).where(inArray(s.swap.circleId, circleIds))
    : [];
  const [preferences] = await db
    .select({ emailNotifications: s.user.emailNotifications })
    .from(s.user)
    .where(eq(s.user.id, ctx.user.id));
  const documents = apps.length
    ? await db
        .select({
          id: s.document.id,
          applicationId: s.document.applicationId,
          name: s.document.name,
          createdAt: s.document.createdAt,
        })
        .from(s.document)
        .where(
          inArray(
            s.document.applicationId,
            apps.map((a) => a.id),
          ),
        )
    : [];
  const contacts = apps.length
    ? await db
        .select()
        .from(s.contact)
        .where(
          inArray(
            s.contact.applicationId,
            apps.map((a) => a.id),
          ),
        )
    : [];
  const closures = await db.select().from(s.closure);
  const registered = await db.select({ id: s.staff.providerId }).from(s.staff);
  const arrangements = await db
    .select()
    .from(s.arrangement)
    .where(eq(s.arrangement.householdId, hid));
  const notifications = await db
    .select()
    .from(s.notification)
    .where(eq(s.notification.householdId, hid));
  const privateSwaps = swaps.filter(
    (r) => r.householdId === hid || r.providerId === hid,
  );
  const messages = privateSwaps.length
    ? await db
        .select()
        .from(s.message)
        .where(
          inArray(
            s.message.swapId,
            privateSwaps.map((r) => r.id),
          ),
        )
    : [];
  const owned = circles.filter((c) => c.ownerId === hid).map((c) => c.id);
  const requests = owned.length
    ? await db
        .select()
        .from(s.membershipRequest)
        .where(inArray(s.membershipRequest.circleId, owned))
    : [];
  const disputes = owned.length
    ? await db
        .select({
          id: s.dispute.id,
          reason: s.dispute.reason,
          status: s.dispute.status,
          circleId: s.swap.circleId,
        })
        .from(s.dispute)
        .innerJoin(s.swap, eq(s.dispute.swapId, s.swap.id))
        .where(inArray(s.swap.circleId, owned))
    : [];
  const circleMembers = circleIds.length
    ? await db
        .select({
          circleId: s.circleMember.circleId,
          householdId: s.circleMember.householdId,
        })
        .from(s.circleMember)
        .where(inArray(s.circleMember.circleId, circleIds))
    : [];
  return {
    closures,
    documents,
    contacts,
    disputes,
    preferences,
    requests,
    registeredIds: registered.map((r) => r.id),
    arrangements,
    notifications,
    messages,
    circleMembers,
    now: Date.now(),
    ctx,
    children,
    apps,
    providers,
    events: events.sort((a, b) => +b.createdAt - +a.createdAt),
    credits,
    offers,
    circles,
    swaps,
  };
}
export type Workspace = NonNullable<Awaited<ReturnType<typeof workspace>>>;
export const money = (n: number, currency = "CAD") =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n / 100);
