"use client";
import { moderate } from "@/lib/portal";
import { useState } from "react";
export function ModerateForm({ id, status }: { id: string; status: string }) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="actions"
      action={async (f) => {
        try {
          const r = await moderate(f);
          setMessage(r.error || "Saved");
        } catch {
          setMessage("Unable to update report");
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <select name="status" aria-label="Report status" defaultValue={status}>
        {["Open", "Reviewed", "Dismissed"].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <button className="outline">Save review</button>
      <span role="status">{message}</span>
    </form>
  );
}
