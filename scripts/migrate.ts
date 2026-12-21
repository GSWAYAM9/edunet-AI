/**
 * Creates/updates every table the app needs.
 *   npm run db:migrate
 * Safe to run more than once. It also removes the sample listings that earlier
 * versions of this script inserted (runs once, then records that it ran).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";

// Columns that identify each sample row, and whether the table has an owner column
// (sample rows never had an owner; anything a real user created is left alone).
const SAMPLE_KEYS: Record<string, { column: string; owner?: string }> = {
  jobs: { column: "title", owner: "posted_by" },
  vendor_listings: { column: "company", owner: "user_id" },
  exams: { column: "title" },
  tours: { column: "title" },
  trainings: { column: "title" },
  universities: { column: "name" },
  partnerships: { column: "school_name", owner: "user_id" },
  events: { column: "title", owner: "user_id" },
};
const ENQUIRY_TABLE: Record<string, string> = { quote: "vendor_listings", tour: "tours", abroad: "universities", partnership: "partnerships" };
const ENROLL_TABLE: Record<string, string> = { training: "trainings", exam: "exams", event: "events" };

async function main() {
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
  const { SCHEMA_SQL } = await import("../src/lib/schema-sql");
  await pool.query(SCHEMA_SQL);

  const done = await pool.query(`SELECT 1 FROM app_meta WHERE key='sample_data_removed'`);
  if (!done.rowCount) {
    console.log("→ Removing sample listings…");
    const keys: Record<string, string[]> = JSON.parse(readFileSync(join(process.cwd(), "db/sample-data-keys.json"), "utf8"));
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      let total = 0;
      for (const [table, { column, owner }] of Object.entries(SAMPLE_KEYS)) {
        const res = await client.query(
          `DELETE FROM ${table} WHERE ${column} = ANY($1::text[])${owner ? ` AND ${owner} IS NULL` : ""}`,
          [keys[table] ?? []],
        );
        total += res.rowCount ?? 0;
      }
      // Enquiries / enrolments that pointed at removed listings.
      for (const [type, table] of Object.entries(ENQUIRY_TABLE)) {
        await client.query(`DELETE FROM enquiries e WHERE item_type=$1 AND NOT EXISTS (SELECT 1 FROM ${table} t WHERE t.id=e.item_id)`, [type]);
      }
      for (const [type, table] of Object.entries(ENROLL_TABLE)) {
        await client.query(`DELETE FROM enrollments e WHERE item_type=$1 AND NOT EXISTS (SELECT 1 FROM ${table} t WHERE t.id=e.item_id)`, [type]);
      }
      await client.query(`INSERT INTO app_meta (key) VALUES ('sample_data_removed')`);
      await client.query("COMMIT");
      console.log(`  removed ${total} sample row(s)`);
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  await pool.end();
  console.log("✓ Database ready");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
