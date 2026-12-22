import Link from "next/link";
import { ArrowLeft, CalendarRange, FileText } from "lucide-react";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { BOARDS } from "@/lib/modules";
import { todayISO } from "@/lib/time";
import { Empty, PageHeader, fmtDate } from "@/components/ui";
import { PlannerForm } from "./PlannerForm";

export const metadata = { title: "Academic Planner – EduConnect" };

const ORDER = `CASE grade WHEN 'Nursery' THEN -2 WHEN 'LKG' THEN -1 WHEN 'UKG' THEN 0 ELSE COALESCE(substring(grade from '\\d+')::int, 99) END`;

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ grade?: string; section?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  if (u.role === "vendor") redirect("/dashboard");
  const [classes, plans] = await Promise.all([
    query<{ grade: string; section: string | null; students: number }>(
      `SELECT grade, section, count(*)::int AS students, min(${ORDER}) AS o FROM erp_students WHERE owner_id=$1 AND admission_status='enrolled'
       GROUP BY grade, section ORDER BY o, grade, section`, [u.id]),
    query<{ id: number; title: string; kind: string; grade: string; section: string | null; created_at: string }>(
      `SELECT id, title, kind, grade, section, created_at FROM erp_plans WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100`, [u.id]),
  ]);
  // Default range: today until the end of the current academic year (31 March).
  const today = todayISO();
  const y = Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) >= 4 ? 1 : 0);
  const term = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + 3, 0)).toISOString().slice(0, 10);
  const end = term < `${y}-03-31` ? term : `${y}-03-31`;
  const mine = sp.grade ? plans.filter((p) => p.grade === sp.grade && (p.section ?? "") === (sp.section ?? "")) : [];
  const others = plans.filter((p) => !mine.includes(p));

  return (
    <>
      <Link href="/dashboard/erp?tab=academics" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900/60 hover:text-ink-900"><ArrowLeft size={15} /> Academics</Link>
      <PageHeader icon={CalendarRange} accent="bg-violet-500" title="Academic Planner"
        subtitle={`Structured schemes of work and lesson plans for ${u.organization ?? "your school"}, aligned to your board and timetable. Download any plan as a PDF.`} />
      <PlannerForm grade={sp.grade ?? ""} section={sp.section ?? ""} board={BOARDS.includes(u.board ?? "") ? u.board! : "CBSE"} boards={BOARDS}
        classes={classes} start={today} end={end} />

      {mine.length > 0 && <PlanList title={`Saved plans for ${sp.grade}${sp.section ? ` – ${sp.section}` : ""}`} plans={mine} />}
      {others.length > 0 ? <PlanList title={mine.length ? "Other saved plans" : "Saved plans"} plans={others} /> :
        !mine.length && <div className="mt-8"><Empty title="No plans yet" hint="Your plans are saved here so you can open, print or download them any time." /></div>}
    </>
  );
}

function PlanList({ title, plans }: { title: string; plans: { id: number; title: string; kind: string; created_at: string }[] }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-bold">{title}</h2>
      <div className="card divide-y divide-ink-900/5">
        {plans.map((p) => (
          <Link key={p.id} href={`/dashboard/erp/planner/${p.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-paper">
            <FileText size={17} className="shrink-0 text-ink-900/45" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.title}</span>
            <span className="chip">{p.kind === "lessons" ? "Lesson plans" : "Scheme of work"}</span>
            <span className="hidden text-xs text-ink-900/50 sm:inline">{fmtDate(p.created_at)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
