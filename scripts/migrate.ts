/**
 * Creates every table the app needs and loads sample data.
 *   npm run db:migrate
 * Safe to run more than once.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";

async function main() {
  // Load .env.local / .env for local runs (Next.js does this itself at runtime).
  for (const f of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(join(process.cwd(), f));
    } catch {
      /* file not present */
    }
  }

  const { auth } = await import("../src/lib/auth");
  const { pool } = await import("../src/lib/db");

  console.log("→ Better Auth tables…");
  const { runMigrations, toBeCreated, toBeAdded } = await getMigrations(auth.options);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    console.log(`  created ${toBeCreated.length} table(s), altered ${toBeAdded.length}`);
  } else {
    console.log("  already up to date");
  }

  console.log("→ App tables…");
  await pool.query(readFileSync(join(process.cwd(), "db/schema.sql"), "utf8"));

  const { rows } = await pool.query<{ n: string }>("SELECT count(*)::text AS n FROM jobs");
  if (rows[0].n === "0") {
    console.log("→ Sample data…");
    await pool.query(readFileSync(join(process.cwd(), "db/seed.sql"), "utf8"));
  } else {
    console.log("→ Sample data already present, skipping");
  }

  await pool.end();
  console.log("✓ Database ready");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
