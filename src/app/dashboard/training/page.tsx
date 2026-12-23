import { Award, BadgeCheck } from "lucide-react";
import { query } from "@/lib/db";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { Empty, FilterBar, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleEnrollment } from "../actions";

export const metadata = { title: "Training – EduConnect" };

export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ audience?: string; q?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  // Training is a teacher feature; the principal dashboard doesn't include Teacher Development.
  if (u.role !== "teacher") redirect("/dashboard");
  const params: unknown[] = [u.id];
  const where: string[] = [];
  if (sp.audience) { params.push(sp.audience); where.push(`audience = $${params.length}`); }
  if (sp.q) { params.push(`%${sp.q}%`); where.push(`(title ILIKE $${params.length} OR description ILIKE $${params.length})`); }
  const rows = await query<{ id: number; title: string; provider: string; audience: string; format: string; duration: string; certification: boolean; price: string | null; description: string; link: string | null; enrolled: boolean }>(
    `SELECT t.*, EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id) AS enrolled
     FROM trainings t ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id`, params);
  return (
    <>
      <PageHeader icon={Award} accent="bg-orange-500" title="Teacher Development"
        subtitle="Training, certification and professional development for principals, teachers and admin staff." />
      <FilterBar>
        <input name="q" defaultValue={sp.q} placeholder="Search courses" className="input min-w-52 flex-1" />
        <select name="audience" defaultValue={sp.audience ?? ""} className="input w-auto">
          <option value="">Everyone</option>{["Principals", "Teachers", "Admin staff"].map((a) => <option key={a}>{a}</option>)}
        </select>
      </FilterBar>
      {rows.length === 0 ? <Empty title={sp.q || sp.audience ? "No courses match" : "No courses listed yet"} hint="New training programmes appear here as soon as they are published." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((t) => (
            <article key={t.id} className="card flex flex-col p-5">
              <div className="flex flex-wrap gap-1.5"><span className="chip">For {t.audience}</span><span className="chip">{t.format}</span><span className="chip">{t.duration}</span>
                {t.certification && <span className="chip bg-emerald-50 text-emerald-700"><BadgeCheck size={12} /> Certificate</span>}</div>
              <h3 className="mt-3 font-bold">{t.title}</h3>
              <p className="text-sm text-ink-900/55">{t.provider}</p>
              <p className="mt-2 text-sm text-ink-900/70">{t.description}</p>
              {t.link && <a href={t.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Official website →</a>}
              <div className="mt-auto flex items-center justify-between pt-4">
                <p className="font-semibold">{t.price ?? "—"}</p>
                <form action={toggleEnrollment}>
                  <input type="hidden" name="item_type" value="training" /><input type="hidden" name="item_id" value={t.id} />
                  <SubmitButton className={t.enrolled ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>{t.enrolled ? "✓ Enrolled" : "Enrol"}</SubmitButton>
                </form>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
