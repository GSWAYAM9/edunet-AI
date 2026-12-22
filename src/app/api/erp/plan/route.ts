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
     WHERE s.owner_id=$1 AND s.admission_status='enrolled' AND s.grade=$2 AND COALESCE(s.section,'')=COALESCE($3,'')`,
    [u.id, p.grade, p.section, todayISO()]);

  let raw: unknown;
  try {
    const res = await gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: planPrompt(p, { school: u.organization || "the school", students: ctx?.students ?? 0, attendance: ctx?.att ?? null }, periods, unit),
      config: {
        abortSignal: AbortSignal.timeout(55_000),
        responseMimeType: "application/json",
        responseSchema: PLAN_SCHEMA,
        maxOutputTokens: 24_000,
        temperature: 0.4,
      },
    });
    raw = JSON.parse(res.text ?? "");
  } catch (e) {
    console.error("plan generation failed", e);
    const msg = e instanceof Error && /abort|timeout/i.test(e.message) ? "The AI took too long. Try a shorter date range or fewer lessons." : "The AI couldn't create the plan just now. Please try again.";
    return NextResponse.json({ error: msg }, { status: 502 });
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
