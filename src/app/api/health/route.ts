import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Deployment self-check. Shows only whether settings exist — never their values. */
export async function GET() {
  const env = Object.fromEntries(
    ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "GEMINI_API_KEY", "BETTER_AUTH_API_KEY"].map((k) => [
      k,
      Boolean(process.env[k]?.trim()),
    ]),
  );
  const url = process.env.DATABASE_URL ?? "";
  let dbHost = "";
  try { dbHost = new URL(url).hostname; } catch { dbHost = url ? "unparseable URL" : ""; }

  let db: Record<string, unknown> = { connected: false };
  try {
    const { query } = await import("@/lib/db");
    const rows = await query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public'
       AND table_name IN ('user','session','account','verification','jobs','erp_students')`,
    );
    const found = rows.map((r) => r.table_name);
    db = { connected: true, authTables: ["user", "session", "account", "verification"].every((t) => found.includes(t)), appTables: found.includes("jobs") };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    db = { connected: false, code: err.code ?? null, error: (err.message ?? "").replace(/\/\/[^@]*@/g, "//***@").slice(0, 200) };
  }

  let auth: Record<string, unknown> = {};
  try {
    const { auth: a } = await import("@/lib/auth");
    auth = { loaded: true, baseURL: a.options.baseURL ?? null };
  } catch (e) {
    auth = { loaded: false, error: ((e as Error).message ?? "").slice(0, 200) };
  }

  return NextResponse.json({ env, dbHost, db, auth, node: process.version });
}
