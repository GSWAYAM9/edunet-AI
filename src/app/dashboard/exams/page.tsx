import { Trophy } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, FilterBar, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleEnrollment } from "../actions";

export const metadata = { title: "Competitive Exams – Principals Connect AI" };
const CATS = ["Space Science", "AI", "Mathematics", "Science", "Olympiad", "Scholarship"];

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ grade?: string; category?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const params: unknown[] = [u.id];
  const where: string[] = [];
  const g = Number(sp.grade);
  if (g >= 1 && g <= 12) { params.push(g); where.push(`grade_min <= $${params.length} AND grade_max >= $${params.length}`); }
  if (sp.category) { params.push(sp.category); where.push(`category = $${params.length}`); }
  const exams = await query<{ id: number; title: string; category: string; grades: string; organizer: string; exam_date: string | null; fee: string | null; mode: string | null; description: string; link: string | null; registered: boolean }>(
    `SELECT e.*, EXISTS (SELECT 1 FROM enrollments r WHERE r.user_id=$1 AND r.item_type='exam' AND r.item_id=e.id) AS registered
     FROM exams e ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY exam_date NULLS LAST`, params);

  return (
    <>
      <PageHeader icon={Trophy} accent="bg-amber-500" title="Competitive Exams"
        subtitle="Space science, AI, mathematics, science, Olympiads and scholarships for your students." />
      <FilterBar>
        <select name="grade" defaultValue={sp.grade ?? ""} className="input w-auto">
          <option value="">All grades</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Grade {i + 1}</option>)}
        </select>
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>{CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </FilterBar>
      {exams.length === 0 ? <Empty title={sp.grade || sp.category ? "No exams match these filters" : "No exams listed yet"} hint="New exams, olympiads and scholarships appear here as soon as they are published." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {exams.map((e) => (
            <article key={e.id} className="card flex flex-col p-5">
              <div className="flex flex-wrap gap-1.5"><span className="chip bg-amber-50 text-amber-800">{e.category}</span><span className="chip">Grades {e.grades}</span>{e.mode && <span className="chip">{e.mode}</span>}</div>
              <h3 className="mt-3 font-bold">{e.title}</h3>
              <p className="text-sm text-ink-900/55">{e.organizer}</p>
              <p className="mt-2 text-sm text-ink-900/70">{e.description}</p>
              {e.link && <a href={e.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Official website →</a>}
              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <p className="text-sm"><span className="font-semibold">{fmtDate(e.exam_date)}</span> · {e.fee ?? "—"}</p>
                <form action={toggleEnrollment}>
                  <input type="hidden" name="item_type" value="exam" /><input type="hidden" name="item_id" value={e.id} />
                  <SubmitButton className={e.registered ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>{e.registered ? "✓ School registered" : "Register school"}</SubmitButton>
                </form>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
