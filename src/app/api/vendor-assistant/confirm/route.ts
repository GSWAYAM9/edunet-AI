import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { executeAction, isAction, type Vendor } from "@/lib/vendor-assistant";

/** Runs (or cancels) an action the Vendor Assistant proposed. Body: { id, cancel? } */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const u = session.user as unknown as Vendor & { role?: string | null };
  if (u.role !== "vendor") return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; cancel?: boolean };
  const id = String(b.id ?? "").slice(0, 40);

  // Claim the action atomically so a double click can't run it twice.
  const row = await queryOne<{ tool: string; args: Record<string, unknown> }>(
    `UPDATE assistant_actions SET status=$3 WHERE id=$1 AND user_id=$2 AND status='pending' AND created_at > now() - interval '1 day' RETURNING tool, args`,
    [id, u.id, b.cancel ? "cancelled" : "running"]);
  if (!row) return NextResponse.json({ error: "This action was already handled or has expired." }, { status: 409 });
  if (b.cancel) return NextResponse.json({ ok: true, message: "Cancelled." });
  if (!isAction(row.tool)) return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  try {
    const r = await executeAction(row.tool, row.args, u);
    await query(`UPDATE assistant_actions SET status=$2, result=$3 WHERE id=$1`, [id, r.ok ? "done" : "failed", r.message]);
    for (const p of ["/dashboard", "/dashboard/requirements", "/dashboard/vendors", "/dashboard/vendor/offers", "/dashboard/vendor/marketing"]) revalidatePath(p);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  } catch (e) {
    await query(`UPDATE assistant_actions SET status='failed', result=$2 WHERE id=$1`, [id, (e as Error).message.slice(0, 300)]);
    return NextResponse.json({ error: "Something went wrong. Nothing was sent." }, { status: 500 });
  }
}
