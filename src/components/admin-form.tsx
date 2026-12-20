"use client";
import { adminManage } from "@/lib/portal";
import { useState } from "react";
export function AdminForm({
  kind,
  providers,
  target,
}: {
  kind: "provider" | "staff" | "user";
  providers: { id: string; name: string }[];
  target?: string;
}) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="actions"
      action={async (f) => {
        const r = await adminManage(f);
        setMessage(r.error || "Saved");
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      {kind === "provider" ? (
        <>
          <label>
            Facility name
            <input name="name" required />
          </label>
          <label>
            Area
            <input name="target" required />
          </label>
          <label>
            Type
            <input name="role" required />
          </label>
        </>
      ) : kind === "staff" ? (
        <>
          <label>
            Staff email
            <input name="name" type="email" required />
          </label>
          <label>
            Provider
            <select name="target">
              {providers.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role
            <select name="role">
              <option>Staff</option>
              <option>Manager</option>
            </select>
          </label>
        </>
      ) : (
        <>
          <input type="hidden" name="name" value="User" />
          <input type="hidden" name="target" value={target} />
          <input type="hidden" name="role" value="parent" />
        </>
      )}
      <button className="outline">
        {kind === "user" ? "Revoke provider access" : "Save"}
      </button>
      <span role="status">{message}</span>
    </form>
  );
}
