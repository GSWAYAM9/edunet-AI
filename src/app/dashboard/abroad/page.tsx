import { GraduationCap } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, FilterBar, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createEnquiry } from "../actions";

export const metadata = { title: "Abroad Studies – Principals Connect AI" };

export default async function AbroadPage({ searchParams }: { searchParams: Promise<{ country?: string; q?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const params: unknown[] = [];
  const where: string[] = [];
  if (sp.country) { params.push(sp.country); where.push(`country = $${params.length}`); }
  if (sp.q) { params.push(`%${sp.q}%`); where.push(`(name ILIKE $${params.length} OR programs ILIKE $${params.length})`); }
  const unis = await query<{ id: number; name: string; country: string; programs: string; intake: string | null; tuition: string | null; ranking: string | null; description: string; link: string | null }>(
    `SELECT * FROM universities ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY name`, params);
  const countries = await query<{ country: string }>(`SELECT DISTINCT country FROM universities ORDER BY country`);
  const mine = await query<{ id: number; name: string; meta: Record<string, string>; status: string; created_at: string }>(
    `SELECT e.id, un.name, e.meta, e.status, e.created_at FROM enquiries e JOIN universities un ON un.id=e.item_id
     WHERE e.item_type='abroad' AND e.user_id=$1 ORDER BY e.created_at DESC`, [u.id]);

  return (
    <>
      <PageHeader icon={GraduationCap} accent="bg-teal-500" title="Abroad Studies"
        subtitle="International university admissions guidance. Request counselling for a student in one step." />
      {mine.length > 0 && (
        <div className="card mb-6 p-5">
          <p className="mb-2 text-sm font-semibold">Counselling requests</p>
          <ul className="space-y-1 text-sm text-ink-900/70">
            {mine.map((m) => <li key={m.id}>• {m.meta.student_name ?? "Student"} ({m.meta.grade ?? "—"}) → {m.name}{m.meta.program ? `, ${m.meta.program}` : ""} · <span className="capitalize">{m.status}</span> · {fmtDate(m.created_at)}</li>)}
          </ul>
        </div>
      )}
      <FilterBar>
        <input name="q" defaultValue={sp.q} placeholder="University or programme" className="input min-w-52 flex-1" />
        <select name="country" defaultValue={sp.country ?? ""} className="input w-auto">
          <option value="">All countries</option>{countries.map((c) => <option key={c.country}>{c.country}</option>)}
        </select>
      </FilterBar>
      <p className="mb-4 text-xs text-ink-900/50">Always confirm current fees and deadlines on the university&apos;s official website.</p>
      {unis.length === 0 ? <Empty title={sp.q || sp.country ? "No universities match" : "No universities listed yet"} hint="Universities appear here as soon as they are added." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {unis.map((un) => (
            <article key={un.id} className="card flex flex-col p-5">
              <div className="flex flex-wrap gap-1.5"><span className="chip">{un.country}</span>{un.ranking && <span className="chip bg-gold-300/40">{un.ranking}</span>}{un.intake && <span className="chip">Intake: {un.intake}</span>}</div>
              <h3 className="mt-3 font-bold">{un.name}</h3>
              <p className="text-sm text-ink-900/60">{un.programs}</p>
              <p className="mt-2 text-sm text-ink-900/70">{un.description}</p>
              {un.tuition && <p className="mt-2 text-sm font-semibold">{un.tuition}</p>}
              {un.link && <a href={un.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Official website →</a>}
              <details className="mt-auto pt-4">
                <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Request counselling</summary>
                <form action={createEnquiry} className="mt-3 grid gap-2 sm:grid-cols-3">
                  <input type="hidden" name="item_type" value="abroad" /><input type="hidden" name="item_id" value={un.id} />
                  <input name="student_name" required placeholder="Student name" className="input" />
                  <input name="grade" placeholder="Class" className="input" />
                  <input name="program" placeholder="Programme" className="input" />
                  <textarea name="details" placeholder="Scores, interests, budget…" className="input min-h-16 sm:col-span-3" />
                  <div className="sm:col-span-3"><SubmitButton>Send request</SubmitButton></div>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
