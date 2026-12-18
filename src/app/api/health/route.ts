import { NextResponse } from "next/server";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Health check. Public callers only get { ok, db }; signed-in admins also see
 * which settings are present (never their values).
 */
export async function GET() {
  let db = false;
  let tables = false;
  let dbError: string | null = null;
  try {
    const { query } = await import("@/lib/db");
    const rows = await query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('user','session','jobs','erp_students')`,
    );
    db = true;
    tables = rows[0]?.n === 4;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    // Error codes/short reasons are safe to show; they never contain credentials.
    dbError = [err.code, err.message ?? "error"].filter(Boolean).join(": ").replace(/\/\/[^@]*@/g, "//***@").slice(0, 120);
  }

  let admin = false;
  try {
    const [{ auth }, { isAdminEmail }] = await Promise.all([import("@/lib/auth"), import("@/lib/admin")]);
    const session = await auth.api.getSession({ headers: await headers() });
    admin = isAdminEmail(session?.user.email);
  } catch {
    /* auth unavailable */
  }

  const body: Record<string, unknown> = { ok: db && tables, db: db ? (tables ? "ready" : "tables missing") : "unreachable" };
  if (dbError) body.reason = dbError;
  if (admin) {
    body.dbError = dbError;
    body.env = Object.fromEntries(
      ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "GEMINI_API_KEY", "BETTER_AUTH_API_KEY", "ADMIN_EMAILS"].map((k) => [k, Boolean(process.env[k]?.trim())]),
    );
  }
  return NextResponse.json(body, { status: body.ok ? 200 : 503 });
}
