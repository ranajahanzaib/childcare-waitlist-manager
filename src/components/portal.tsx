import { db } from "@/db";
import * as s from "@/db/schema";
import { portalAccess } from "@/lib/portal";
import { eq, inArray } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { AdminForm } from "./admin-form";
import { DisputeForm } from "./dispute-form";
import { ModerateForm } from "./moderate-form";
import { PortalForm } from "./portal-form";
export async function Portal({ path }: { path: string }) {
  const ctx = await portalAccess();
  if (!ctx) redirect("/login");
  if (path.startsWith("admin")) {
    if (ctx.user.role !== "admin") notFound();
    const section = path.split("/")[1] || "reports";
    const users = await db
      .select({ id: s.user.id, name: s.user.name, role: s.user.role })
      .from(s.user);
    const providers = await db.select().from(s.provider);
    const reports = await db.select().from(s.report);
    const disputes = await db.select().from(s.dispute);
    const audit = await db.select().from(s.auditLog);
    return (
      <main className="content">
        <div className="eyebrow">PLATFORM WORKSPACE</div>
        <h1>Administration</h1>
        <nav className="actions">
          {["users", "providers", "reports", "disputes", "audit-log"].map(
            (x) => (
              <a key={x} className="outline" href={"/admin/" + x}>
                {x}
              </a>
            ),
          )}
        </nav>
        <section className="panel tablepanel">
          <h2>{section}</h2>
          {section === "users" &&
            users.map((u) => (
              <div className="record" key={u.id}>
                {u.name}
                <span>{u.role}</span>
                {u.role === "provider" && (
                  <AdminForm kind="user" target={u.id} providers={providers} />
                )}
              </div>
            ))}
          {section === "providers" && (
            <>
              <AdminForm kind="provider" providers={providers} />
              <h2>Assign provider staff</h2>
              <AdminForm kind="staff" providers={providers} />
            </>
          )}
          {section === "providers" &&
            providers.map((p) => (
              <div className="record" key={p.id}>
                {p.name}
                <span>{p.type}</span>
              </div>
            ))}
          {section === "reports" &&
            reports.map((r) => (
              <div className="record" key={r.id}>
                <div>
                  <strong>{r.subject}</strong>
                  <p>{r.detail}</p>
                </div>
                <ModerateForm id={r.id} status={r.status} />
              </div>
            ))}
          {section === "disputes" &&
            disputes.map((r) => (
              <div className="record" key={r.id}>
                <div>
                  {r.reason}
                  <p>{r.status}</p>
                </div>
                {r.status === "Open" && <DisputeForm id={r.id} />}
              </div>
            ))}
          {section === "audit-log" &&
            audit.map((r) => (
              <div className="record" key={r.id}>
                {r.action} · {r.target}
                <span>{r.createdAt.toISOString()}</span>
              </div>
            ))}
        </section>
      </main>
    );
  }
  if (!ctx.staff) notFound();
  const [p] = await db
    .select()
    .from(s.provider)
    .where(eq(s.provider.id, ctx.staff.providerId));
  const apps = await db
    .select()
    .from(s.application)
    .where(eq(s.application.providerId, p.id));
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
  const closures = await db
    .select()
    .from(s.closure)
    .where(eq(s.closure.providerId, p.id));
  const availability = await db
    .select()
    .from(s.availability)
    .where(eq(s.availability.providerId, p.id));
  return (
    <main className="content">
      <div className="eyebrow">PROVIDER WORKSPACE</div>
      <h1>{p.name}</h1>
      <nav className="actions">
        {[
          "",
          "/applications",
          "/waitlist",
          "/offers",
          "/availability",
          "/settings",
        ].map((x) => (
          <a className="outline" key={x} href={"/provider" + x}>
            {x.slice(1) || "Overview"}
          </a>
        ))}
      </nav>
      <section className="panel tablepanel">
        {path === "/provider/settings" && (
          <>
            <h2>Facility profile</h2>
            <PortalForm profile={p} />
          </>
        )}
        <h2>Applications</h2>
        {apps.map((a) => (
          <div className="record" key={a.id}>
            <div>
              {a.id} · {a.status}
            </div>
            <PortalForm id={a.id} />
          </div>
        ))}
        <h2>Offers</h2>
        {offers.map((o) => (
          <div className="record" key={o.id}>
            {o.id} · {o.status}
            <div>
              {responses
                .filter((r) => r.offerId === o.id && r.channel === "Platform")
                .map((r) => (
                  <p key={r.id}>
                    {r.decision} · {r.createdAt.toISOString()}
                  </p>
                ))}
            </div>
          </div>
        ))}
        <h2>Availability</h2>
        {availability.map((a) => (
          <div className="record" key={a.id}>
            {a.date} · {a.capacity} places
          </div>
        ))}
        <PortalForm />
        <h2>Closure dates</h2>
        {closures.map((c) => (
          <div className="record" key={c.id}>
            {c.date}
          </div>
        ))}
        {ctx.staff.role === "Manager" && <PortalForm closure />}
      </section>
    </main>
  );
}
