/** Academic Planner: plan parameters, schedule periods, Gemini output schema and normalisation. */

export type PlanKind = "scheme" | "lessons";

export type PlanParams = {
  kind: PlanKind;
  grade: string;
  section: string | null;
  subject: string;
  board: string;
  textbook: string;
  start: string;          // YYYY-MM-DD (scheme)
  end: string;            // YYYY-MM-DD (scheme)
  periodsPerWeek: number;
  periodMinutes: number;
  topic: string;          // lessons
  lessonCount: number;    // lessons
  notes: string;
};

export type PlanPeriod = { label: string; from: string; to: string };

export type AcademicPlan = {
  title: string;
  overview: string;
  goals: string[];
  units: { name: string; periods: number; topics: string[]; outcomes: string[] }[];
  schedule: { label: string; dates: string; unit: string; topics: string; objectives: string; activities: string; assessment: string; homework: string }[];
  assessments: { name: string; when: string; type: string; weightage: string; covers: string }[];
  resources: string[];
  lessons: {
    title: string; duration: string; objectives: string[]; materials: string[];
    steps: { phase: string; minutes: number; activity: string }[];
    assessment: string; homework: string; differentiation: string;
  }[];
};

export const GRADES = ["Nursery", "LKG", "UKG", ...Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`)];

export const SUBJECTS = [
  "English", "Hindi", "Mathematics", "Science", "Environmental Studies (EVS)", "Social Science", "Physics", "Chemistry", "Biology",
  "History", "Geography", "Political Science", "Economics", "Computer Science", "Informatics Practices", "Accountancy",
  "Business Studies", "Sanskrit", "French", "German", "Art & Craft", "Music", "Physical Education", "General Knowledge", "Value Education",
];

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const isoOf = (t: Date) => t.toISOString().slice(0, 10);
export const fmtShort = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`; };
export const fmtLong = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };

export function weeksBetween(start: string, end: string) {
  return Math.max(1, Math.ceil((+d(end) - +d(start) + 86400000) / (7 * 86400000)));
}

/** Weekly rows for up to 16 weeks; monthly rows beyond that (a full year stays readable). */
export function buildPeriods(start: string, end: string): { unit: "week" | "month"; periods: PlanPeriod[] } {
  const weeks = weeksBetween(start, end);
  const periods: PlanPeriod[] = [];
  if (weeks <= 16) {
    for (let i = 0; i < weeks; i++) {
      const from = new Date(+d(start) + i * 7 * 86400000);
      const to = new Date(Math.min(+from + 6 * 86400000, +d(end)));
      periods.push({ label: `Week ${i + 1}`, from: isoOf(from), to: isoOf(to) });
    }
    return { unit: "week", periods };
  }
  let cur = d(start);
  while (cur <= d(end) && periods.length < 14) {
    const monthEnd = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 0));
    const to = monthEnd > d(end) ? d(end) : monthEnd;
    periods.push({ label: `${MON[cur.getUTCMonth()]} ${cur.getUTCFullYear()}`, from: isoOf(cur), to: isoOf(to) });
    cur = new Date(+monthEnd + 86400000);
  }
  return { unit: "month", periods };
}

const str = { type: "string" };
const strArr = { type: "array", items: str };

export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    title: str,
    overview: str,
    goals: strArr,
    units: { type: "array", items: { type: "object", properties: { name: str, periods: { type: "integer" }, topics: strArr, outcomes: strArr }, required: ["name", "periods", "topics", "outcomes"] } },
    schedule: { type: "array", items: { type: "object", properties: { label: str, unit: str, topics: str, objectives: str, activities: str, assessment: str, homework: str }, required: ["label", "unit", "topics", "objectives", "activities", "assessment", "homework"] } },
    assessments: { type: "array", items: { type: "object", properties: { name: str, when: str, type: str, weightage: str, covers: str }, required: ["name", "when", "type", "weightage", "covers"] } },
    resources: strArr,
    lessons: { type: "array", items: { type: "object", properties: {
      title: str, duration: str, objectives: strArr, materials: strArr,
      steps: { type: "array", items: { type: "object", properties: { phase: str, minutes: { type: "integer" }, activity: str }, required: ["phase", "minutes", "activity"] } },
      assessment: str, homework: str, differentiation: str,
    }, required: ["title", "duration", "objectives", "materials", "steps", "assessment", "homework", "differentiation"] } },
  },
  required: ["title", "overview", "goals", "units", "schedule", "assessments", "resources", "lessons"],
};

export function planPrompt(p: PlanParams, ctx: { school: string; students: number; attendance: number | null }, periods: PlanPeriod[], unit: "week" | "month") {
  const cls = `${p.grade}${p.section ? ` (Section ${p.section})` : ""}`;
  const common = `You are an experienced ${p.board} curriculum coordinator in India writing for a school principal.
School: ${ctx.school}. Class: ${cls}, ${ctx.students || "unknown number of"} students${ctx.attendance !== null ? `, recent attendance ${ctx.attendance}%` : ""}.
Subject: ${p.subject}. Board / curriculum: ${p.board}.${p.textbook ? ` Textbook: ${p.textbook}.` : ""}
Teaching time: ${p.periodsPerWeek} periods per week, ${p.periodMinutes} minutes each.
${p.notes ? `Principal's instructions: ${p.notes}\n` : ""}
Rules:
- Follow the ${p.board} syllabus for this class and subject. Use real chapter/unit names from the prescribed textbook only when you are confident; otherwise describe topics generically. Never invent page numbers, exam dates or statistics.
- Be competency-based (NEP 2020 where relevant): clear, measurable learning outcomes; activities that are practical for an Indian classroom.
- Keep each text field short and concrete (one or two sentences, or a comma-separated list). No markdown, no HTML.
- Write in English unless the subject is a language, in which case topic names may be in that language.`;
  if (p.kind === "lessons") {
    return `${common}

Task: write ${p.lessonCount} detailed, consecutive lesson plan(s) for the topic "${p.topic}". Each lesson fits one ${p.periodMinutes}-minute period; step minutes must add up to ${p.periodMinutes}.
Use phases like Warm-up, Introduction, Explanation, Guided practice, Independent practice, Wrap-up.
Return: title, a 2-sentence overview, 3-5 goals, units = [one unit for this topic with periods = ${p.lessonCount}], schedule = [], assessments = [], 3-6 resources, and lessons (exactly ${p.lessonCount}).`;
  }
  return `${common}

Task: a scheme of work from ${fmtLong(periods[0].from)} to ${fmtLong(periods[periods.length - 1].to)} (${periods.length} ${unit}s, about ${p.periodsPerWeek * weeksBetween(periods[0].from, periods[periods.length - 1].to)} periods in total).
Return:
- title, a 2-3 sentence overview and 4-6 goals for the period.
- units: the syllabus units in teaching order with the number of periods each (realistic for the time available).
- schedule: EXACTLY ${periods.length} entries, one per ${unit}, in this order with these labels: ${periods.map((x) => x.label).join(", ")}. Each has the unit, topics, learning objectives, classroom activities, assessment (formative check), and homework. Include revision and assessment slots at sensible points.
- assessments: periodic tests, projects, practicals or portfolio work with when, type, weightage (as a percentage or marks) and what they cover.
- resources: 4-8 textbooks, manipulatives, labs or reputable free resources (e.g. NCERT, DIKSHA) — no URLs.
- lessons: 2 detailed sample lesson plans for the first two topics, each fitting a ${p.periodMinutes}-minute period (step minutes add up to ${p.periodMinutes}).`;
}

const s = (v: unknown, max = 600) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/<[^>]+>/g, "").replace(/\*\*/g, "").trim().slice(0, max);
const arr = <T,>(v: unknown, f: (x: unknown) => T, max = 40): T[] => (Array.isArray(v) ? v.slice(0, max).map(f) : []);

/** Makes Gemini's JSON safe to store and render; schedule rows are pinned to our own period labels and dates. */
export function normalisePlan(raw: unknown, periods: PlanPeriod[]): AcademicPlan {
  const r = (raw ?? {}) as Record<string, unknown>;
  const o = (x: unknown) => (x ?? {}) as Record<string, unknown>;
  const schedule = arr(r.schedule, (x) => {
    const e = o(x);
    return { label: s(e.label, 40), dates: "", unit: s(e.unit, 160), topics: s(e.topics), objectives: s(e.objectives), activities: s(e.activities), assessment: s(e.assessment, 300), homework: s(e.homework, 300) };
  }, 60).slice(0, periods.length || 60);
  schedule.forEach((e, i) => {
    const p = periods[i];
    if (p) { e.label = p.label; e.dates = p.from === p.to ? fmtShort(p.from) : `${fmtShort(p.from)} – ${fmtShort(p.to)}`; }
  });
  return {
    title: s(r.title, 160) || "Academic plan",
    overview: s(r.overview, 1200),
    goals: arr(r.goals, (x) => s(x, 300), 10),
    units: arr(r.units, (x) => { const u = o(x); return { name: s(u.name, 160), periods: Math.max(0, Math.min(400, Math.round(Number(u.periods) || 0))), topics: arr(u.topics, (t) => s(t, 200), 20), outcomes: arr(u.outcomes, (t) => s(t, 300), 10) }; }, 30),
    schedule,
    assessments: arr(r.assessments, (x) => { const a = o(x); return { name: s(a.name, 120), when: s(a.when, 80), type: s(a.type, 80), weightage: s(a.weightage, 40), covers: s(a.covers, 400) }; }, 20),
    resources: arr(r.resources, (x) => s(x, 200), 12),
    lessons: arr(r.lessons, (x) => {
      const l = o(x);
      return {
        title: s(l.title, 160), duration: s(l.duration, 40), objectives: arr(l.objectives, (t) => s(t, 300), 8), materials: arr(l.materials, (t) => s(t, 200), 12),
        steps: arr(l.steps, (y) => { const st = o(y); return { phase: s(st.phase, 60), minutes: Math.max(0, Math.min(180, Math.round(Number(st.minutes) || 0))), activity: s(st.activity, 700) }; }, 12),
        assessment: s(l.assessment, 400), homework: s(l.homework, 300), differentiation: s(l.differentiation, 400),
      };
    }, 6),
  };
}
