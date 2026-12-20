"use client";
import { onboard } from "@/lib/actions";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function Onboard() {
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <main className="authpage">
      <form
        className="panel authcard"
        action={async (f) => {
          const r = await onboard(f);
          if (r.error) setError(r.error);
          else router.push("/dashboard");
        }}
      >
        <div className="brandmark">W</div>
        <h1>Set up your household</h1>
        <label>
          Household name
          <input name="name" required />
        </label>
        <p role="alert">{error}</p>
        <button className="primary">Create household</button>
      </form>
    </main>
  );
}
