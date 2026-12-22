import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { deletePlan } from "../actions";
import { DownloadPdf } from "./DownloadPdf";
import { planMeta, type PlanDoc } from "./plan-doc";

export const metadata = { title: "Academic Plan – EduConnect" };

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const row = await queryOne<Omit<PlanDoc, "school" | "author">>(
    `SELECT id, title, kind, params, plan, created_at FROM erp_plans WHERE id=$1 AND owner_id=$2`, [Number(id) || 0, u.id]);
  if (!row) notFound();
  const doc: PlanDoc = { ...row, school: u.organization ?? "", author: u.name };
  const { plan, params: p } = doc;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link href={`/dashboard/erp/planner?grade=${encodeURIComponent(p.grade)}&section=${encodeURIComponent(p.section ?? "")}`} className="mr-auto inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900/60 hover:text-ink-900"><ArrowLeft size={15} /> Academic Planner</Link>
        <DownloadPdf doc={doc} />
        <form action={deletePlan}><input type="hidden" name="id" value={doc.id} /><SubmitButton className="btn-ghost"><Trash2 size={15} /> Delete</SubmitButton></form>
      </div>

      <article className="card overflow-hidden">
        <header className="bg-ink-900 px-6 py-7 text-white sm:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold-400">{p.kind === "lessons" ? "Lesson plans" : "Scheme of work"}{doc.school ? ` · ${doc.school}` : ""}</p>
          <h1 className="h-display mt-2 text-3xl font-semibold">{plan.title}</h1>
          <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {planMeta(doc).map(([k, v]) => <div key={k}><dt className="text-white/50">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </header>

        <div className="space-y-10 px-6 py-8 sm:px-10">
          {(plan.overview || plan.goals.length > 0) && (
            <Section title="Overview">
              {plan.overview && <p className="text-[0.95rem] leading-relaxed text-ink-900/80">{plan.overview}</p>}
              {plan.goals.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{plan.goals.map((g, i) => <li key={i} className="flex gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />{g}</li>)}</ul>}
            </Section>
          )}

          {plan.units.length > 0 && (
            <Section title="Units">
              <Table head={["#", "Unit", "Periods", "Topics", "Learning outcomes"]} widths={["w-10", "w-48", "w-20", "", ""]}
                rows={plan.units.map((u, i) => [String(i + 1), <b key="n">{u.name}</b>, String(u.periods || "—"), u.topics.join(", "), <ul key="o" className="list-disc pl-4">{u.outcomes.map((o, j) => <li key={j}>{o}</li>)}</ul>])} />
            </Section>
          )}

          {plan.schedule.length > 0 && (
            <Section title={`${p.kind === "scheme" && plan.schedule[0]?.label.startsWith("Week") ? "Week-by-week" : "Month-by-month"} schedule`}>
              <Table head={["When", "Unit & topics", "Objectives", "Activities", "Assessment", "Homework"]} widths={["w-28", "", "", "", "", ""]}
                rows={plan.schedule.map((s) => [<span key="w"><b>{s.label}</b><br /><span className="text-xs text-ink-900/50">{s.dates}</span></span>,
                  <span key="t"><span className="text-xs font-semibold text-gold-600">{s.unit}</span><br />{s.topics}</span>, s.objectives, s.activities, s.assessment, s.homework])} />
            </Section>
          )}

          {plan.assessments.length > 0 && (
            <Section title="Assessment plan">
              <Table head={["Assessment", "When", "Type", "Weightage", "Covers"]} widths={["w-48", "w-32", "w-32", "w-24", ""]}
                rows={plan.assessments.map((a) => [<b key="n">{a.name}</b>, a.when, a.type, a.weightage, a.covers])} />
            </Section>
          )}

          {plan.lessons.length > 0 && (
            <Section title={p.kind === "lessons" ? "Lesson plans" : "Sample lesson plans"}>
              <div className="space-y-6">
                {plan.lessons.map((l, i) => (
                  <div key={i} className="rounded-2xl ring-1 ring-ink-900/10">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink-900/10 bg-paper px-5 py-3">
                      <h3 className="font-bold">Lesson {i + 1}: {l.title}</h3>
                      <span className="text-xs font-semibold text-ink-900/55">{l.duration}</span>
                    </div>
                    <div className="grid gap-5 p-5 lg:grid-cols-3">
                      <div className="space-y-4 text-sm">
                        <Mini title="Objectives"><ul className="list-disc space-y-1 pl-4">{l.objectives.map((o, j) => <li key={j}>{o}</li>)}</ul></Mini>
                        {l.materials.length > 0 && <Mini title="Materials">{l.materials.join(", ")}</Mini>}
                      </div>
                      <div className="lg:col-span-2">
                        <table className="w-full text-sm">
                          <tbody className="divide-y divide-ink-900/5">
                            {l.steps.map((s, j) => (
                              <tr key={j} className="align-top">
                                <td className="w-36 py-2 pr-3"><b>{s.phase}</b><br /><span className="text-xs text-ink-900/50">{s.minutes} min</span></td>
                                <td className="py-2 text-ink-900/80">{s.activity}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="grid gap-4 text-sm sm:grid-cols-3 lg:col-span-3">
                        {l.assessment && <Mini title="Check for understanding">{l.assessment}</Mini>}
                        {l.homework && <Mini title="Homework">{l.homework}</Mini>}
                        {l.differentiation && <Mini title="Differentiation">{l.differentiation}</Mini>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {plan.resources.length > 0 && (
            <Section title="Resources">
              <ul className="grid gap-2 sm:grid-cols-2">{plan.resources.map((r, i) => <li key={i} className="flex gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />{r}</li>)}</ul>
            </Section>
          )}

          <p className="border-t border-ink-900/10 pt-4 text-xs text-ink-900/45">
            Prepared by {doc.author} on {fmtDate(doc.created_at)} with EduConnect Academic Planner (AI-generated; review against your syllabus and school calendar).
          </p>
        </div>
      </article>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h2 className="h-display mb-4 text-xl font-semibold">{title}</h2>{children}</section>;
}
function Mini({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-900/50">{title}</p><div className="text-ink-900/80">{children}</div></div>;
}
function Table({ head, rows, widths }: { head: string[]; rows: React.ReactNode[][]; widths: string[] }) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-ink-900/10">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
          <tr>{head.map((h, i) => <th key={h} className={`px-3 py-2.5 font-semibold ${widths[i]}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5">
          {rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className="px-3 py-2.5 text-ink-900/85">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
