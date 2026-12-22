import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";
import { todayISO } from "@/lib/time";
import { BOARDS } from "@/lib/modules";
import { PLAN_SCHEMA, buildPeriods, normalisePlan, planPrompt, weeksBetween, type PlanParams } from "@/lib/academic-plan";

export const maxDuration = 60;
const HOURLY_LIMIT = 15;

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(+new Date(`${v}T00:00:00Z`));

/** Academic Planner: generates a scheme of work or lesson plans with Gemini and saves it. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const u = session.user as typeof session.user & { role?: string; organization?: string; board?: string };
  if (u.role === "vendor") return NextResponse.json({ error: "The Academic Planner is for schools." }, { status: 403 });

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const p: PlanParams = {
    kind: b.kind === "lessons" ? "lessons" : "scheme",
    grade: txt(b.grade, 20),
    section: txt(b.section, 10) || null,
    subject: txt(b.subject, 60),
    board: BOARDS.includes(txt(b.board, 40)) ? txt(b.board, 40) : (u.board || "CBSE"),
    textbook: txt(b.textbook, 120),
    start: txt(b.start, 10),
    end: txt(b.end, 10),
    periodsPerWeek: int(b.periodsPerWeek, 1, 14, 6),
    periodMinutes: int(b.periodMinutes, 20, 120, 40),
    topic: txt(b.topic, 160),
    lessonCount: int(b.lessonCount, 1, 6, 3),
    notes: txt(b.notes, 600),
  };
  if (!p.grade) return NextResponse.json({ error: "Choose a class." }, { status: 400 });
  if (!p.subject) return NextResponse.json({ error: "Choose a subject." }, { status: 400 });
  let periods: ReturnType<typeof buildPeriods>["periods"] = [];
  let unit: "week" | "month" = "week";
  if (p.kind === "scheme") {
    if (!isDate(p.start) || !isDate(p.end) || p.end < p.start) return NextResponse.json({ error: "Choose a valid start and end date." }, { status: 400 });
    if (weeksBetween(p.start, p.end) > 53) return NextResponse.json({ error: "Plans can cover up to one academic year (53 weeks)." }, { status: 400 });
    ({ periods, unit } = buildPeriods(p.start, p.end));
  } else if (!p.topic) {
    return NextResponse.json({ error: "Enter the topic or chapter for the lesson plans." }, { status: 400 });
  }

  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM erp_plans WHERE owner_id=$1 AND created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= HOURLY_LIMIT) return NextResponse.json({ error: `You've created ${HOURLY_LIMIT} plans in the last hour. Please try again a little later.` }, { status: 429 });

  const ctx = await queryOne<{ students: number; att: number | null }>(
    `SELECT count(DISTINCT s.id)::int AS students,
            round(100.0 * count(a.*) FILTER (WHERE a.status IN ('present','late')) / NULLIF(count(a.*),0))::int AS att
     FROM erp_students s LEFT JOIN erp_attendance a ON a.student_id=s.id AND a.day > $4::date - 30
     WHERE s.owner_id=$1 AND s.admission_status='enrolled' AND s.grade=$2 AND ($3::text IS NULL OR s.section=$3)`,
    [u.id, p.grade, p.section, todayISO()]);

  const prompt = planPrompt(p, { school: u.organization || "the school", students: ctx?.students ?? 0, attendance: ctx?.att ?? null }, periods, unit);
  const deadline = Date.now() + 56_000;
  let raw: unknown = null;
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 3 && !raw; attempt++) {
    const left = deadline - Date.now();
    if (left < 8_000) break;
    try {
      const res = await gemini().models.generateContent({
        model: GEMINI_MODEL,
        // After a cut-off answer, ask for a tighter plan so it fits.
        contents: attempt > 1 && lastErr instanceof SyntaxError ? `${prompt}\n\nKeep every text field under 20 words so the whole plan fits in one response.` : prompt,
        config: {
          abortSignal: AbortSignal.timeout(left),
          responseMimeType: "application/json",
          responseSchema: PLAN_SCHEMA,
          maxOutputTokens: 32_000,
          temperature: 0.4,
        },
      });
      const text = res.text ?? "";
      const finish = res.candidates?.[0]?.finishReason;
      if (!text) throw Object.assign(new Error(`Empty response (${finish ?? "no reason"})`), { status: finish === "SAFETY" ? 400 : 500 });
      raw = JSON.parse(text); // SyntaxError when the answer was cut off (MAX_TOKENS)
    } catch (e) {
      lastErr = e;
      const status = (e as { status?: number }).status;
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`plan generation attempt ${attempt} failed`, status ?? "", msg.slice(0, 400));
      const retryable = e instanceof SyntaxError || status === 429 || status === 500 || status === 503 || /overloaded|UNAVAILABLE|INTERNAL|fetch failed|ECONNRESET/i.test(msg);
      if (!retryable) break;
      if (!(e instanceof SyntaxError)) await new Promise((r) => setTimeout(r, Math.min(4_000, 1_500 * attempt)));
    }
  }
  if (!raw) {
    const status = (lastErr as { status?: number } | null)?.status;
    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? "");
    const friendly =
      lastErr instanceof SyntaxError ? "The plan was too long for one response. Try a shorter date range (for example one term at a time)."
      : status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg) ? "The Gemini API key has hit its usage limit. Wait a minute and try again; if it keeps happening, check the quota or billing for the key in Google AI Studio."
      : status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg) ? "The Gemini API key was rejected. Check GEMINI_API_KEY in Vercel."
      : status === 404 ? `The Gemini model "${GEMINI_MODEL}" isn't available for this key. Set GEMINI_MODEL in Vercel to a model the key can use.`
      : /abort|timeout|deadline/i.test(msg) ? "The AI took too long. Try a shorter date range or fewer lessons."
      : status === 503 || /overloaded|UNAVAILABLE/i.test(msg) ? "Google's AI service is busy right now. Please try again in a minute."
      : "The AI couldn't create the plan just now. Please try again.";
    const detail = (msg.match(/"message"\s*:\s*"([^"]+)"/)?.[1] ?? msg).slice(0, 160);
    return NextResponse.json({ error: friendly, code: status ?? null, detail }, { status: 502 });
  }
  const plan = normalisePlan(raw, periods);
  if (p.kind === "scheme" ? !plan.schedule.length : !plan.lessons.length) {
    return NextResponse.json({ error: "The AI returned an incomplete plan. Please try again." }, { status: 502 });
  }
  const title = `${p.subject} · ${p.grade}${p.section ? `-${p.section}` : ""} · ${p.kind === "lessons" ? `Lesson plans: ${p.topic}` : "Scheme of work"}`.slice(0, 200);
  const row = await queryOne<{ id: number }>(
    `INSERT INTO erp_plans (owner_id, grade, section, subject, kind, title, params, plan) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [u.id, p.grade, p.section, p.subject, p.kind, title, JSON.stringify(p), JSON.stringify(plan)]);
  return NextResponse.json({ id: row!.id });
}
