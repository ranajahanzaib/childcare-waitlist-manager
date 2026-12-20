"use client";
import { deleteAccount } from "@/lib/actions";
import { useState } from "react";
export function DeleteAccount() {
  const [message, setMessage] = useState("");
  return (
    <form
      className="dialogform"
      action={async (f) => {
        const r = await deleteAccount(f);
        if (r.error) setMessage(r.error);
        else location.replace("/login");
      }}
    >
      <p>
        Deleting your account removes your access. Household records are removed
        when you are the sole member. Credit records retain an anonymous
        household reference for accounting.
      </p>
      <label>
        Password
        <input
          type="password"
          name="password"
          required
          autoComplete="current-password"
        />
      </label>
      <label>
        Type DELETE to confirm
        <input name="confirm" required pattern="DELETE" />
      </label>
      <p role="alert">{message}</p>
      <button className="outline">Delete account permanently</button>
    </form>
  );
}
