/**
 * PERMANENTLY deletes every member account and everything they created.
 *   npm run db:delete-users -- --confirm
 *
 * Removes: users, sessions, linked Google accounts, posts, likes, follows, messages,
 * job vacancies + applications, vendor listings, quotation/tour/abroad/partnership enquiries,
 * enrolments, partnership posts, events hosted by members, School ERP data and AI history.
 * Keeps: exams, tours, trainings and universities published from the admin panel.
 */
import { join } from "node:path";

async function main() {
  if (!process.argv.includes("--confirm")) {
    console.log("This permanently deletes ALL users and their data. Re-run with --confirm to proceed.");
    process.exit(1);
  }
  for (const f of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(join(process.cwd(), f));
    } catch {
      /* not present */
    }
  }
  const { pool } = await import("../src/lib/db");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const before = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "user"`);
    // Things a member owns that would otherwise be left behind with no owner.
    await client.query(`DELETE FROM jobs WHERE posted_by IS NOT NULL`);
    await client.query(`DELETE FROM vendor_listings WHERE user_id IS NOT NULL`);
    await client.query(`DELETE FROM partnerships WHERE user_id IS NOT NULL`);
    await client.query(`DELETE FROM events WHERE user_id IS NOT NULL`);
    // Everything else references "user" with ON DELETE CASCADE.
    await client.query(`DELETE FROM "user"`);
    await client.query(`DELETE FROM verification`);
    await client.query("COMMIT");
    console.log(`✓ Deleted ${before.rows[0].n} user(s) and their data.`);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
