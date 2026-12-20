"use client";
import { resolveDispute } from "@/lib/portal";
import { useState } from "react";
export function DisputeForm({ id }: { id: string }) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="actions"
      action={async (f) => {
        const r = await resolveDispute(f);
        setMessage(r.error || "Resolved");
      }}
    >
      <input type="hidden" name="id" value={id} />
      <label>
        Outcome
        <select name="outcome">
          <option>Return reserve</option>
          <option>Settle care</option>
        </select>
      </label>
      <label>
        Reason
        <input name="reason" required minLength={5} />
      </label>
      <button className="outline">Resolve dispute</button>
      <span role="status">{message}</span>
    </form>
  );
}
