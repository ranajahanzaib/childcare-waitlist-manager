"use client";
import { providerAction } from "@/lib/portal";
import { useState } from "react";
export function PortalForm({
  id,
  profile,
  closure,
}: {
  id?: string;
  closure?: boolean;
  profile?: { name: string; type: string; area: string };
}) {
  const [error, setError] = useState("");
  return (
    <form
      className="actions"
      action={async (f) => {
        const r = await providerAction(f);
        setError(r.error || "Saved");
      }}
    >
      {closure ? (
        <>
          <input type="hidden" name="kind" value="closure" />
          <label>
            Closure date
            <input name="date" type="date" required />
          </label>
        </>
      ) : profile ? (
        <>
          <input type="hidden" name="kind" value="profile" />
          <label>
            Facility name
            <input name="name" defaultValue={profile.name} required />
          </label>
          <label>
            Type
            <input name="type" defaultValue={profile.type} required />
          </label>
          <label>
            General area
            <input name="area" defaultValue={profile.area} required />
          </label>
        </>
      ) : id ? (
        <>
          <input type="hidden" name="id" value={id} />
          <select name="kind">
            <option value="status">Update status</option>
            <option value="offer">Issue offer</option>
          </select>
          <select name="status">
            {["Applied", "Waitlisted", "Withdrawn", "Expired"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <input name="startDate" type="date" aria-label="Offer start date" />
          <input
            name="deadline"
            placeholder="Deadline ISO with timezone"
            aria-label="Deadline ISO with timezone"
          />
          <input
            name="deposit"
            type="number"
            min="0"
            defaultValue="0"
            aria-label="Deposit"
          />
          <input
            name="fees"
            type="number"
            min="0"
            defaultValue="0"
            aria-label="Additional fees"
          />
          <input
            name="terms"
            placeholder="Offer terms"
            aria-label="Offer terms"
          />
          <input
            name="contact"
            placeholder="Contact details"
            aria-label="Contact details"
          />
          <input
            name="days"
            defaultValue="Mon,Tue,Wed,Thu,Fri"
            aria-label="Offered days"
          />
          <input name="monthly" type="number" aria-label="Monthly cost" />
          <input
            name="start"
            type="time"
            defaultValue="08:00"
            aria-label="Start time"
          />
          <input
            name="end"
            type="time"
            defaultValue="17:00"
            aria-label="End time"
          />
        </>
      ) : (
        <>
          <input type="hidden" name="kind" value="availability" />
          <input
            name="date"
            type="date"
            required
            aria-label="Availability date"
          />
          <input
            name="capacity"
            type="number"
            min="0"
            required
            aria-label="Capacity"
          />
        </>
      )}
      <button className="outline">Save</button>
      <span role="status">{error}</span>
    </form>
  );
}
