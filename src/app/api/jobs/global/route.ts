import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { query, queryOne } from "@/lib/db";
import { GLOBAL_COUNTRIES, MAX_LANE, searchGlobalJobs } from "@/lib/global-jobs";
import { isAdminEmail } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const Params = z.object({
  category: z.enum(["principal", "vice-principal", "teacher", "administrative"]),
  country: z.string().refine((c) => GLOBAL_COUNTRIES.includes(c), "Unsupported country"),
  state: z.string().max(60).optional(),
  city: z.string().max(60).optional(),
  keywords: z.string().max(80).optional(),
  lane: z.coerce.number().int().min(1).max(MAX_LANE).optional(),
});

// One search runs 5 lanes (5 look-ups), so this allows about 40 fresh searches an hour; saved results are free.
const PER_HOUR = 200;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = Params.safeParse(sp);
  if (!parsed.success) return NextResponse.json({ error: "Choose a role and a country." }, { status: 400 });

  const used = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM ai_messages WHERE user_id=$1 AND channel='jobs' AND created_at > now() - interval '1 hour'`,
    [session.user.id],
  );
  if ((used?.n ?? 0) >= PER_HOUR) {
    return NextResponse.json({ error: "You've run a lot of worldwide searches this hour. Please try again later." }, { status: 429 });
  }
  try {
    const result = await searchGlobalJobs(parsed.data);
    // Only fresh look-ups count towards the hourly limit; saved results are free.
    if (!result.cached) {
      await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,'jobs','user',$2)`, [session.user.id, JSON.stringify(parsed.data)]);
    }
    const { diag, ...pub } = result;
    return NextResponse.json(isAdminEmail(session.user.email) && new URL(req.url).searchParams.has("debug") ? { ...pub, diag } : pub);
  } catch (err) {
    const status = (err as { status?: number }).status;
    console.error("Global job search failed", status, (err as Error).message);
    const m = (err as Error).message ?? "";
    const timedOut = (err as Error).name === "TimeoutError" || (err as Error).name === "AbortError" || /aborted|timeout/i.test(m);
    const msg = timedOut
      ? "The search took too long. Please try again, or add a city or subject to narrow it."
      : status === 429 && /quota|billing|RESOURCE_EXHAUSTED/i.test(m)
      ? "Worldwide search has reached its Gemini usage limit for now. Please try again later."
      : status === 429
        ? "Live search is busy right now. Please try again in a minute."
        : "Live job search is temporarily unavailable. Please try again.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
