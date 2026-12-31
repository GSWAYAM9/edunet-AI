import { Plane } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, FilterBar, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createEnquiry } from "../actions";

export const metadata = { title: "Educational Tours – Principals Connect AI" };
const REGIONS = ["USA", "India", "Europe", "Asia", "Exchange"];

export default async function ToursPage({ searchParams }: { searchParams: Promise<{ region?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const params: unknown[] = [u.id];
  let where = "";
  if (sp.region) { params.push(sp.region); where = `WHERE region = $2`; }
  const tours = await query<{ id: number; title: string; destination: string; region: string; duration_days: number; price_per_student: string; min_group: number; grades: string | null; highlights: string; description: string; link: string | null; enquired: boolean }>(
    `SELECT t.*, EXISTS (SELECT 1 FROM enquiries e WHERE e.item_type='tour' AND e.item_id=t.id AND e.user_id=$1) AS enquired FROM tours t ${where} ORDER BY id`, params);
  const mine = await query<{ id: number; title: string; meta: Record<string, string>; status: string; created_at: string }>(
    `SELECT e.id, t.title, e.meta, e.status, e.created_at FROM enquiries e JOIN tours t ON t.id=e.item_id WHERE e.item_type='tour' AND e.user_id=$1 ORDER BY e.created_at DESC`, [u.id]);

  return (
    <>
      <PageHeader icon={Plane} accent="bg-cyan-500" title="Educational Tours"
        subtitle="Space centre visits, Europe and international student exchange — fully managed group tours." />
      {mine.length > 0 && (
        <div className="card mb-6 p-5">
          <p className="mb-2 text-sm font-semibold">Your tour enquiries</p>
          <ul className="space-y-1 text-sm text-ink-900/70">
            {mine.map((m) => <li key={m.id}>• {m.title} — {m.meta.students ?? "?"} students{m.meta.month ? `, ${m.meta.month}` : ""} · <span className="capitalize">{m.status}</span> · {fmtDate(m.created_at)}</li>)}
          </ul>
        </div>
      )}
      <FilterBar>
        <select name="region" defaultValue={sp.region ?? ""} className="input w-auto">
          <option value="">All destinations</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </FilterBar>
      {tours.length === 0 ? <Empty title={sp.region ? "No tours for this destination yet" : "No tours listed yet"} hint="New educational tours appear here as soon as they are published." /> : (
        <div className="grid gap-5 lg:grid-cols-2">
          {tours.map((t) => (
            <article key={t.id} className="card overflow-hidden">
              <div className="bg-gradient-to-br from-ink-900 to-ink-700 p-5 text-white">
                <span className="chip bg-white/15 text-white">{t.region}</span>
                <h3 className="h-display mt-3 text-xl font-semibold">{t.title}</h3>
                <p className="text-sm text-white/70">{t.destination}</p>
              </div>
              <div className="p-5">
                <div className="flex flex-wrap gap-1.5">
                  <span className="chip">{t.duration_days} days</span><span className="chip">Min {t.min_group} students</span>{t.grades && <span className="chip">Grades {t.grades}</span>}
                  <span className="chip bg-emerald-50 text-emerald-700">{t.price_per_student} / student</span>
                </div>
                <p className="mt-3 text-sm"><span className="font-semibold">Highlights:</span> {t.highlights}</p>
                <p className="mt-1 text-sm text-ink-900/65">{t.description}</p>
                {t.link && <a href={t.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Official website →</a>}
                <div className="mt-4">
                  {t.enquired ? <span className="chip bg-emerald-50 text-emerald-700">✓ Enquiry sent — our team will contact you</span> : (
                    <details>
                      <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Plan this tour</summary>
                      <form action={createEnquiry} className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input type="hidden" name="item_type" value="tour" /><input type="hidden" name="item_id" value={t.id} />
                        <input name="students" type="number" min={1} required placeholder="Number of students" className="input" />
                        <input name="month" placeholder="Preferred month" className="input" />
                        <textarea name="details" placeholder="Grades, budget, special requirements…" className="input min-h-16 sm:col-span-2" />
                        <div className="sm:col-span-2"><SubmitButton>Send enquiry</SubmitButton></div>
                      </form>
                    </details>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
