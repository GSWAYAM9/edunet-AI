import { Briefcase, Home, MapPin } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { BOARDS } from "@/lib/modules";
import { COUNTRIES } from "@/lib/countries";
import { Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { applyJob, postJob, setApplicationStatus } from "../actions";
import { WorldwideJobs } from "./WorldwideJobs";
import { GLOBAL_COUNTRIES } from "@/lib/global-jobs";

export const metadata = { title: "Global Job Portal – Principals Connect AI" };

const CATS = [
  ["principal", "Principal"], ["vice-principal", "Vice Principal / Head"], ["teacher", "Teacher"], ["administrative", "Administrative"],
] as const;

type SP = Promise<{ tab?: string; q?: string; category?: string; country?: string; acc?: string }>;

export default async function JobsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["browse", "worldwide", "applied", "posted"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={Briefcase} accent="bg-indigo-500" title="Global Job Portal"
        subtitle="Principal, vice-principal, teacher and administrative vacancies worldwide." />
      <Tabs base="/dashboard/jobs" current={tab} tabs={[{ id: "browse", label: "On this network" }, { id: "worldwide", label: "Worldwide (live)" }, { id: "applied", label: "My applications" }, { id: "posted", label: "Posted by me" }]} />
      {tab === "browse" && <Browse userId={u.id} sp={sp} org={u.organization ?? ""} country={u.country ?? ""} city={u.city ?? ""} />}
      {tab === "worldwide" && <WorldwideJobs countries={GLOBAL_COUNTRIES} defaultCountry={u.country ?? ""} />}
      {tab === "applied" && <Applied userId={u.id} />}
      {tab === "posted" && <Posted userId={u.id} />}
    </>
  );
}

async function Browse({ userId, sp, org, country, city }: { userId: string; sp: { q?: string; category?: string; country?: string; acc?: string }; org: string; country: string; city: string }) {
  const params: unknown[] = [userId];
  const where: string[] = [];
  if (sp.q) { params.push(`%${sp.q}%`); const p = `$${params.length}`; where.push(`(j.title ILIKE ${p} OR j.subject ILIKE ${p} OR j.school_name ILIKE ${p} OR j.description ILIKE ${p} OR j.city ILIKE ${p})`); }
  if (sp.category) { params.push(sp.category); where.push(`j.category = $${params.length}`); }
  if (sp.country) { params.push(`%${sp.country}%`); where.push(`j.country ILIKE $${params.length}`); }
  if (sp.acc === "1") where.push(`j.accommodation`);
  const jobs = await query<{
    id: number; title: string; category: string; subject: string | null; school_name: string; country: string; city: string | null;
    board: string | null; salary: string | null; accommodation: boolean; experience_min: number; description: string; created_at: string; applied: boolean; mine: boolean;
  }>(
    `SELECT j.*, EXISTS (SELECT 1 FROM job_applications a WHERE a.job_id=j.id AND a.user_id=$1) AS applied, (j.posted_by=$1) AS mine
     FROM jobs j ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY j.created_at DESC LIMIT 100`,
    params,
  );

  return (
    <>
      <FormPanel title="＋ Post a vacancy" action={postJob} submit="Publish vacancy">
        <Field label="Job title *"><input name="title" required className="input" placeholder="e.g. PGT Physics" /></Field>
        <Field label="Category *">
          <select name="category" required className="input">{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Subject"><input name="subject" className="input" placeholder="For teaching roles" /></Field>
        <Field label="School name *"><input name="school_name" required defaultValue={org} className="input" /></Field>
        <Field label="Country *">
          <select name="country" required defaultValue={country || "India"} className="input">{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="City"><input name="city" defaultValue={city} className="input" /></Field>
        <Field label="Board">
          <select name="board" className="input"><option value="">—</option>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select>
        </Field>
        <Field label="Salary / package"><input name="salary" className="input" placeholder="e.g. ₹60,000 – ₹80,000 / month" /></Field>
        <Field label="Minimum experience (years)"><input name="experience_min" type="number" min={0} defaultValue={0} className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="accommodation" className="h-4 w-4 accent-ink-900" /> Accommodation provided</label>
        <Field label="Description *" full><textarea name="description" required className="input min-h-28" placeholder="Responsibilities, requirements, benefits…" /></Field>
      </FormPanel>

      <FilterBar>
        <input name="q" defaultValue={sp.q} placeholder="Role, subject, school or city" className="input min-w-52 flex-1" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input name="country" defaultValue={sp.country} placeholder="Country" className="input w-40" />
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="acc" value="1" defaultChecked={sp.acc === "1"} className="h-4 w-4 accent-ink-900" /> With accommodation</label>
      </FilterBar>

      <p className="mb-3 text-sm text-ink-900/55">{jobs.length} vacanc{jobs.length === 1 ? "y" : "ies"}</p>
      {jobs.length === 0 ? <Empty title={sp.q || sp.category || sp.country || sp.acc ? "No vacancies match" : "No vacancies posted yet"} hint="Schools can post a vacancy with “Post a vacancy” above." /> : (
        <div className="space-y-4">
          {jobs.map((j) => (
            <article key={j.id} id={`job-${j.id}`} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">{j.title}</h3>
                  <p className="text-sm text-ink-900/65">{j.school_name}</p>
                </div>
                {j.salary && <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">{j.salary}</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="chip"><MapPin size={12} /> {[j.city, j.country].filter(Boolean).join(", ")}</span>
                <span className="chip capitalize">{j.category.replace("-", " ")}</span>
                {j.board && <span className="chip">{j.board}</span>}
                {j.experience_min > 0 && <span className="chip">{j.experience_min}+ yrs</span>}
                {j.accommodation && <span className="chip bg-gold-300/50"><Home size={12} /> Accommodation</span>}
                <span className="chip">Posted {fmtDate(j.created_at)}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-900/70">{j.description}</p>
              <div className="mt-4">
                {j.mine ? <span className="chip">Your posting</span> : j.applied ? (
                  <span className="chip bg-emerald-50 text-emerald-700">✓ Applied</span>
                ) : (
                  <details className="group">
                    <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Apply now</summary>
                    <form action={applyJob} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input type="hidden" name="id" value={j.id} />
                      <input name="cover_note" maxLength={2000} placeholder="Short cover note (optional)" className="input flex-1" />
                      <SubmitButton>Submit application</SubmitButton>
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

async function Applied({ userId }: { userId: string }) {
  const rows = await query<{ id: number; status: string; created_at: string; title: string; school_name: string; country: string; city: string | null }>(
    `SELECT a.id, a.status, a.created_at, j.title, j.school_name, j.country, j.city
     FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=$1 ORDER BY a.created_at DESC`, [userId]);
  if (!rows.length) return <Empty title="No applications yet" hint="Browse vacancies and apply in one click." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{r.title}</p>
            <p className="text-sm text-ink-900/55">{r.school_name} · {[r.city, r.country].filter(Boolean).join(", ")} · Applied {fmtDate(r.created_at)}</p>
          </div>
          <StatusChip status={r.status} />
        </div>
      ))}
    </div>
  );
}

async function Posted({ userId }: { userId: string }) {
  const rows = await query<{
    job_id: number; title: string; app_id: number | null; status: string | null; cover_note: string | null;
    name: string | null; email: string | null; designation: string | null; organization: string | null; exp: number | null;
  }>(
    `SELECT j.id AS job_id, j.title, a.id AS app_id, a.status, a.cover_note, u.name, u.email, u.designation, u.organization, u."experienceYears" AS exp
     FROM jobs j LEFT JOIN job_applications a ON a.job_id=j.id LEFT JOIN "user" u ON u.id=a.user_id
     WHERE j.posted_by=$1 ORDER BY j.created_at DESC, a.created_at`, [userId]);
  if (!rows.length) return <Empty title="You haven't posted any vacancies" hint="Use “Post a vacancy” on the Browse tab." />;
  const byJob = new Map<number, typeof rows>();
  rows.forEach((r) => byJob.set(r.job_id, [...(byJob.get(r.job_id) ?? []), r]));
  return (
    <div className="space-y-4">
      {[...byJob.values()].map((apps) => (
        <div key={apps[0].job_id} className="card p-5">
          <h3 className="font-bold">{apps[0].title}</h3>
          {apps[0].app_id === null ? <p className="mt-2 text-sm text-ink-900/55">No applicants yet.</p> : (
            <ul className="mt-3 divide-y divide-ink-900/5">
              {apps.map((a) => (
                <li key={a.app_id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{a.name} <span className="font-normal text-ink-900/55">· {a.email}</span></p>
                    <p className="text-xs text-ink-900/55">{[a.designation, a.organization, a.exp ? `${a.exp} yrs` : null].filter(Boolean).join(" · ")}</p>
                    {a.cover_note && <p className="mt-1 text-sm text-ink-900/70">“{a.cover_note}”</p>}
                  </div>
                  <form action={setApplicationStatus} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={a.app_id!} />
                    <select name="status" defaultValue={a.status ?? "submitted"} className="input w-auto py-1.5 text-xs">
                      {["submitted", "shortlisted", "rejected", "hired"].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <SubmitButton className="btn-ghost btn-sm">Update</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const c = { submitted: "bg-paper-2", shortlisted: "bg-sky-50 text-sky-700", rejected: "bg-rose-50 text-rose-700", hired: "bg-emerald-50 text-emerald-700" }[status] ?? "";
  return <span className={`chip capitalize ${c}`}>{status}</span>;
}
