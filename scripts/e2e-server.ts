import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const directory = mkdtempSync(join(tmpdir(), "waitlist-e2e-"));
const env: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_URL: "",
  NODE_ENV: "development",
  PGLITE_DATA_DIR: join(directory, "database"),
  BETTER_AUTH_URL: "http://127.0.0.1:3100",
  WATCHPACK_POLLING: "true",
};
for (const command of ["migrate", "seed"]) {
  const result = spawnSync("pnpm", [command], { env, stdio: "inherit" });
  if (result.status !== 0) {
    rmSync(directory, { recursive: true, force: true });
    process.exit(result.status || 1);
  }
}
const server = spawn(
  "pnpm",
  ["dev", "--hostname", "127.0.0.1", "--port", "3100"],
  { env, stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => server.kill(signal));
server.on("exit", (code) => {
  rmSync(directory, { recursive: true, force: true });
  process.exit(code || 0);
});
