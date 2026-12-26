import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { GLOBAL_COUNTRIES } from "@/lib/global-jobs";
import { searchGlobalTenders, TENDER_MAX_PAGES, WORLDWIDE } from "@/lib/global-tenders";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { isAdminEmail } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Params = z.object({
  category: z.string().refine((c) => VENDOR_CATEGORIES.includes(c), "Unsupported category"),
  country: z.string().refine((c) => c === WORLDWIDE || GLOBAL_COUNTRIES.includes(c), "Unsupported country"),
  keywords: z.string().max(80).optional(),
  page: z.coerce.number().int().min(1).max(TENDER_MAX_PAGES).optional(),
});

const PER_HOUR = 40;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const me = await queryOne<{ role: string | null }>(`SELECT role FROM "user" WHERE id=$1`, [session.user.id]);
  if (me?.role !== "vendor" && !isAdminEmail(session.user.email)) {
    return NextResponse.json({ error: "Worldwide tender search is for vendor accounts." }, { status: 403 });
  }

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = Params.safeParse(sp);
  if (!parsed.success) return NextResponse.json({ error: "Choose a category and a country." }, { status: 400 });

  const used = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM ai_messages WHERE user_id=$1 AND channel='tenders' AND created_at > now() - interval '1 hour'`,
    [session.user.id],
  );
  if ((used?.n ?? 0) >= PER_HOUR) {
    return NextResponse.json({ error: "You've run a lot of worldwide searches this hour. Please try again later." }, { status: 429 });
  }
  try {
    const result = await searchGlobalTenders(parsed.data);
    if (!result.cached) {
      await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,'tenders','user',$2)`, [session.user.id, JSON.stringify(parsed.data)]);
    }
    const { diag, ...pub } = result;
    return NextResponse.json(isAdminEmail(session.user.email) && new URL(req.url).searchParams.has("debug") ? { ...pub, diag } : pub);
  } catch (err) {
    const status = (err as { status?: number }).status;
    console.error("Global tender search failed", status, (err as Error).message);
    const m = (err as Error).message ?? "";
    const timedOut = (err as Error).name === "TimeoutError" || (err as Error).name === "AbortError" || /aborted|timeout/i.test(m);
    const msg = timedOut
      ? "The search took too long. Please try again, or pick a country to narrow it."
      : status === 429 && /quota|billing|RESOURCE_EXHAUSTED/i.test(m)
        ? "Worldwide search has reached its Gemini usage limit for now. Please try again later."
        : status === 429
          ? "Live search is busy right now. Please try again in a minute."
          : "Live tender search is temporarily unavailable. Please try again.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
