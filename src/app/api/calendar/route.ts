import { db } from "@/db";
import * as s from "@/db/schema";
import { context } from "@/lib/data";
import { eq, inArray } from "drizzle-orm";
export async function GET() {
  const ctx = await context();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  const rows = await db
    .select()
    .from(s.arrangement)
    .where(eq(s.arrangement.householdId, ctx.house.id));
  const closures = rows.length
    ? await db
        .select()
        .from(s.closure)
        .where(
          inArray(
            s.closure.providerId,
            rows.map((r) => r.providerId),
          ),
        )
    : [];
  const escape = (v: string) =>
    v
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  const by: Record<string, string> = {
    Mon: "MO",
    Tue: "TU",
    Wed: "WE",
    Thu: "TH",
    Fri: "FR",
    Sat: "SA",
    Sun: "SU",
  };
  const events = rows.flatMap((r) => {
    const first = new Date(r.startDate + "T12:00:00Z");
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 0; i < 7 && !r.days.includes(names[first.getUTCDay()]); i++)
      first.setUTCDate(first.getUTCDate() + 1);
    const day = first.toISOString().slice(0, 10).replaceAll("-", "");
    const time = (t: string) => t.replace(":", "") + "00";
    const rule =
      "RRULE:FREQ=WEEKLY;BYDAY=" +
      r.days
        .map((d) => by[d])
        .filter(Boolean)
        .join(",") +
      (r.endDate ? ";UNTIL=" + r.endDate.replaceAll("-", "") + "T235959Z" : "");
    return [
      "BEGIN:VEVENT",
      "UID:" + r.id + "@waitlist.local",
      "DTSTAMP:" +
        new Date()
          .toISOString()
          .replace(/[-:]/g, "")
          .replace(/\.\d{3}/, ""),
      "DTSTART;TZID=" + r.timezone + ":" + day + "T" + time(r.start),
      "DTEND;TZID=" + r.timezone + ":" + day + "T" + time(r.end),
      rule,
      ...closures
        .filter(
          (c) =>
            c.providerId === r.providerId &&
            c.date >= r.startDate &&
            (!r.endDate || c.date <= r.endDate),
        )
        .map(
          (c) =>
            "EXDATE;TZID=" +
            r.timezone +
            ":" +
            c.date.replaceAll("-", "") +
            "T" +
            time(r.start),
        ),
      "SUMMARY:" + escape("Childcare arrangement"),
      "END:VEVENT",
    ];
  });
  return new Response(
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Waitlist Managed//Calendar//EN",
      ...events,
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": "attachment; filename=childcare.ics",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
