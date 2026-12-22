"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, CalendarRange, LoaderCircle, Sparkles } from "lucide-react";
import { GRADES, SUBJECTS, buildPeriods, weeksBetween } from "@/lib/academic-plan";

type Props = { grade: string; section: string; board: string; boards: string[]; classes: { grade: string; section: string | null; students: number }[]; start: string; end: string };

export function PlannerForm(p: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<"scheme" | "lessons">("scheme");
  const [grade, setGrade] = useState(p.grade || p.classes[0]?.grade || "Class 1");
  const [section, setSection] = useState(p.grade ? p.section : (p.classes[0]?.section ?? ""));
  const [subject, setSubject] = useState("Mathematics");
  const [other, setOther] = useState("");
  const [board, setBoard] = useState(p.board);
  const [textbook, setTextbook] = useState("");
  const [start, setStart] = useState(p.start);
  const [end, setEnd] = useState(p.end);
  const [ppw, setPpw] = useState(6);
  const [mins, setMins] = useState(40);
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(3);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const validRange = start && end && end >= start && weeksBetween(start, end) <= 53;
  const span = validRange ? buildPeriods(start, end) : null;
  // Every class, plus any non-standard class names from the ERP; every section A–F plus any the ERP uses.
  const grades = [...GRADES, ...p.classes.map((c) => c.grade).filter((g, i, a) => !GRADES.includes(g) && a.indexOf(g) === i)];
  const counts = new Map(p.classes.filter((c) => c.grade === grade).map((c) => [c.section ?? "", c.students]));
  const sections = [...new Set(["A", "B", "C", "D", "E", "F", ...[...counts.keys()].filter(Boolean)])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const total = [...counts.values()].reduce((a, b) => a + b, 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const r = await fetch("/api/erp/plan", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, grade, section, subject: subject === "Other" ? other : subject, board, textbook, start, end, periodsPerWeek: ppw, periodMinutes: mins, topic, lessonCount: count, notes }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`${j.error || "Something went wrong."}${j.detail ? ` (${j.code ? `${j.code}: ` : ""}${j.detail})` : ""}`);
      router.push(`/dashboard/erp/planner/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-6">
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {([["scheme", CalendarRange, "Scheme of work", "Term or full-year plan: units, week-by-week schedule, assessments, sample lessons"],
           ["lessons", BookOpenCheck, "Lesson plans", "Detailed period-by-period plans for one topic or chapter"]] as const).map(([k, Icon, t, d]) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`flex gap-3 rounded-2xl p-4 text-left ring-1 transition ${kind === k ? "bg-gold-300/15 ring-2 ring-gold-500" : "ring-ink-900/10 hover:bg-paper"}`}>
            <Icon size={20} className={kind === k ? "text-gold-600" : "text-ink-900/50"} />
            <span><span className="block font-semibold">{t}</span><span className="text-xs text-ink-900/55">{d}</span></span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block"><span className="label">Class *</span>
          <select value={grade} onChange={(e) => { setGrade(e.target.value); setSection(""); }} className="input">
            {grades.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Section</span>
          <select value={section} onChange={(e) => setSection(e.target.value)} className="input">
            <option value="">All sections{total ? ` (${total} students)` : ""}</option>
            {sections.map((s) => <option key={s} value={s}>Section {s}{counts.get(s) ? ` (${counts.get(s)} students)` : ""}</option>)}
          </select>
        </label>
        <label className="block"><span className="label">Subject *</span>
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className="input">
            {SUBJECTS.map((s) => <option key={s}>{s}</option>)}<option>Other</option>
          </select>
        </label>
        {subject === "Other" && (
          <label className="block"><span className="label">Subject name *</span><input required value={other} onChange={(e) => setOther(e.target.value)} maxLength={60} className="input" placeholder="e.g. Robotics" /></label>
        )}
        <label className="block"><span className="label">Board / curriculum</span>
          <select value={board} onChange={(e) => setBoard(e.target.value)} className="input">{p.boards.map((b) => <option key={b}>{b}</option>)}</select>
        </label>
        <label className="block"><span className="label">Textbook (optional)</span><input value={textbook} onChange={(e) => setTextbook(e.target.value)} maxLength={120} className="input" placeholder="e.g. NCERT Math-Magic" /></label>

        {kind === "scheme" ? (
          <>
            <label className="block"><span className="label">From *</span><input type="date" required value={start} onChange={(e) => setStart(e.target.value)} className="input" /></label>
            <label className="block"><span className="label">To *</span><input type="date" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="input" /></label>
          </>
        ) : (
          <>
            <label className="block sm:col-span-2 lg:col-span-1"><span className="label">Topic / chapter *</span><input required value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={160} className="input" placeholder="e.g. Fractions – equivalent fractions" /></label>
            <label className="block"><span className="label">Number of lessons</span>
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="input">{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </label>
          </>
        )}
        {kind === "scheme" && (
          <label className="block"><span className="label">Periods per week</span><input type="number" min={1} max={14} value={ppw} onChange={(e) => setPpw(Number(e.target.value))} className="input" /></label>
        )}
        <label className="block"><span className="label">Minutes per period</span><input type="number" min={20} max={120} step={5} value={mins} onChange={(e) => setMins(Number(e.target.value))} className="input" /></label>
        <label className="block sm:col-span-2 lg:col-span-3"><span className="label">Instructions for the AI (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={600} className="input min-h-20" placeholder="e.g. Half-yearly exam in the last week of September; add one project; include activity-based learning for slower learners." />
        </label>
      </div>

      {kind === "scheme" && (
        <p className="mt-3 text-xs text-ink-900/55">
          {span ? `${weeksBetween(start, end)} weeks · ${span.unit === "week" ? "week-by-week" : "month-by-month"} schedule (${span.periods.length} rows) · about ${ppw * weeksBetween(start, end)} periods`
            : "Choose a date range of up to one academic year."}
        </p>
      )}
      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{err}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button disabled={busy || (kind === "scheme" && !validRange)} className="btn-primary">
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy ? "Planning… this takes up to a minute" : `Create ${kind === "scheme" ? "academic plan" : "lesson plans"}`}
        </button>
        <span className="text-xs text-ink-900/50">Generated with Google Gemini. Review before sharing with staff.</span>
      </div>
    </form>
  );
}
