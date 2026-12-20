import { db } from "@/db";
import * as schema from "@/db/schema";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
function createAuth() {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? "local-development-secret-change-before-deployment"
      : undefined);
  if (!secret) throw Error("BETTER_AUTH_SECRET is required in production.");
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true },
    secret,
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "parent", input: false },
      },
    },
  });
}
let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return (instance ??= createAuth());
}
