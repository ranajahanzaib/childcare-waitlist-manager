import { db } from "@/db";
import * as s from "@/db/schema";
import { context } from "@/lib/data";
import { and, eq } from "drizzle-orm";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await context();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const [row] = await db
    .select()
    .from(s.document)
    .innerJoin(s.application, eq(s.document.applicationId, s.application.id))
    .where(
      and(eq(s.document.id, id), eq(s.application.householdId, ctx.house.id)),
    );
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(
    new Uint8Array(Buffer.from(row.application_document.content, "base64")),
    {
      headers: {
        "Content-Type": row.application_document.mime,
        "Content-Disposition":
          "attachment; filename=" +
          JSON.stringify(row.application_document.name),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    },
  );
}
