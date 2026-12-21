import { Handshake } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { COUNTRIES } from "@/lib/countries";
import { Empty, Field, FilterBar, FormPanel, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createEnquiry, postPartnership } from "../actions";

export const metadata = { title: "School Partnerships – Principals Connect AI" };
const KINDS = ["Sister School", "Student Exchange", "Cultural Exchange", "Teacher Exchange", "Joint Project"];

export default async function PartnershipsPage({ searchParams }: { searchParams: Promise<{ kind?: string; country?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const params: unknown[] = [u.id];
  const where: string[] = ["(p.moderation='ok' OR p.user_id=$1)"];
  if (sp.kind) { params.push(sp.kind); where.push(`p.kind = $${params.length}`); }
  if (sp.country) { params.push(`%${sp.country}%`); where.push(`p.country ILIKE $${params.length}`); }
  const rows = await query<{ id: number; school_name: string; country: string; kind: string; grades: string | null; description: string; created_at: string; mine: boolean; interested: boolean }>(
    `SELECT p.*, (p.user_id=$1) AS mine,
            EXISTS (SELECT 1 FROM enquiries e WHERE e.item_type='partnership' AND e.item_id=p.id AND e.user_id=$1) AS interested
     FROM partnerships p ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY p.created_at DESC`, params);
  const received = await query<{ id: number; school_name: string; details: string | null; name: string; email: string; organization: string | null; country: string | null; created_at: string }>(
    `SELECT e.id, p.school_name, e.details, u.name, u.email, u.organization, u.country, e.created_at FROM enquiries e
     JOIN partnerships p ON p.id=e.item_id JOIN "user" u ON u.id=e.user_id
     WHERE e.item_type='partnership' AND p.user_id=$1 ORDER BY e.created_at DESC`, [u.id]);

  return (
    <>
      <PageHeader icon={Handshake} accent="bg-fuchsia-500" title="School Partnerships"
        subtitle="Global collaborations, cultural exchange and sister-school programmes." />
      <FormPanel title="＋ Post a partnership opportunity" action={postPartnership} submit="Publish">
        <Field label="School name *"><input name="school_name" required defaultValue={u.organization ?? ""} className="input" /></Field>
        <Field label="Country *"><select name="country" required defaultValue={u.country ?? "India"} className="input">{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Type *"><select name="kind" required className="input">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Grades"><input name="grades" className="input" placeholder="e.g. 8-11" /></Field>
        <Field label="What are you looking for? *" full><textarea name="description" required className="input min-h-24" /></Field>
      </FormPanel>
      {received.length > 0 && (
        <div className="card mb-6 p-5">
          <p className="mb-3 text-sm font-semibold">Interest received ({received.length})</p>
          <ul className="space-y-3">
            {received.map((r) => (
              <li key={r.id} className="text-sm">
                <p><span className="font-semibold">{r.name}</span> · {r.organization ?? ""} {r.country ? `(${r.country})` : ""} · {r.email}</p>
                <p className="text-ink-900/65">{r.details}</p>
                <p className="text-xs text-ink-900/45">Re: {r.school_name} · {fmtDate(r.created_at)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FilterBar>
        <select name="kind" defaultValue={sp.kind ?? ""} className="input w-auto"><option value="">All types</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        <input name="country" defaultValue={sp.country} placeholder="Country" className="input w-44" />
      </FilterBar>
      {rows.length === 0 ? <Empty title={sp.kind || sp.country ? "No opportunities match" : "No partnership opportunities yet"} hint="Be the first — post what your school is looking for above." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((p) => (
            <article key={p.id} className="card flex flex-col p-5">
              <div className="flex flex-wrap gap-1.5"><span className="chip bg-fuchsia-50 text-fuchsia-700">{p.kind}</span><span className="chip">{p.country}</span>{p.grades && <span className="chip">Grades {p.grades}</span>}</div>
              <h3 className="mt-3 font-bold">{p.school_name}</h3>
              <p className="mt-1 text-sm text-ink-900/70">{p.description}</p>
              <div className="mt-auto pt-4">
                {p.mine ? <span className="chip">Your opportunity</span> : p.interested ? <span className="chip bg-emerald-50 text-emerald-700">✓ Interest sent</span> : (
                  <details>
                    <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Express interest</summary>
                    <form action={createEnquiry} className="mt-3 flex flex-col gap-2">
                      <input type="hidden" name="item_type" value="partnership" /><input type="hidden" name="item_id" value={p.id} />
                      <textarea name="details" required placeholder="Introduce your school and what you propose…" className="input min-h-20" />
                      <SubmitButton>Send</SubmitButton>
                    </form>
                  </details>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
