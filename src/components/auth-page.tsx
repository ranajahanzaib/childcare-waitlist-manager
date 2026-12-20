"use client";
import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
type Fields = { name: string; email: string; password: string };
const client = createAuthClient();
export function AuthPage({ register }: { register: boolean }) {
  const [error, setError] = useState("");
  const router = useRouter();
  const {
    register: field,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Fields>();
  async function submit(f: Fields) {
    const r = register
      ? await client.signUp.email(f)
      : await client.signIn.email({ email: f.email, password: f.password });
    if (r.error) {
      setError(r.error.message || "Sign in failed");
      return;
    }
    const session = await client.getSession();
    const role = (session.data?.user as { role?: string } | undefined)?.role;
    router.push(
      register
        ? "/onboarding"
        : role === "provider"
          ? "/provider"
          : role === "admin"
            ? "/admin"
            : "/dashboard",
    );
    router.refresh();
  }
  return (
    <main className="authpage">
      <form onSubmit={handleSubmit(submit)} className="panel authcard">
        <div className="brandmark">W</div>
        <h1>{register ? "Create an account" : "Welcome back"}</h1>
        <p>Waitlist, Managed</p>
        {register && (
          <label>
            Name
            <input {...field("name", { required: "Name is required" })} />
            <span role="alert">{errors.name?.message}</span>
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            {...field("email", { required: "Email is required" })}
          />
          <span role="alert">{errors.email?.message}</span>
        </label>
        <label>
          Password
          <input
            type="password"
            {...field("password", {
              required: "Password is required",
              minLength: { value: 8, message: "Use at least 8 characters" },
            })}
          />
          <span role="alert">{errors.password?.message}</span>
        </label>
        <p role="alert">{error}</p>
        <button disabled={isSubmitting} className="primary">
          {register ? "Register" : "Sign in"}
        </button>
        <a href={register ? "/login" : "/register"}>
          {register ? "Sign in" : "Create an account"}
        </a>
      </form>
    </main>
  );
}
