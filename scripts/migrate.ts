import { migrate as pg } from "drizzle-orm/node-postgres/migrator";
import { migrate as lite } from "drizzle-orm/pglite/migrator";
import { db } from "../src/db";
async function main() {
  if (process.env.DATABASE_URL) await pg(db, { migrationsFolder: "drizzle" });
  else
    await lite(db as unknown as Parameters<typeof lite>[0], {
      migrationsFolder: "drizzle",
    });
  console.log("Migrations applied");
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
