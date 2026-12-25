"use client";
import { useState } from "react";
import { Briefcase, Building2, CalendarClock, CalendarDays, ExternalLink, Globe, LoaderCircle, MapPin, Search, Wallet } from "lucide-react";

type Job = { title: string; employer: string | null; location: string | null; salary: string | null; employmentType?: string | null; posted: string | null; closing?: string | null; summary: string | null; requirements?: string | null; url: string; sourceUrl?: string | null; source: string };
type Result = { provider: "web"; jobs: Job[]; searchWidget?: string | null; cached?: boolean; note?: string };

const CATS = [["principal", "Principal / Head of School"], ["vice-principal", "Vice Principal / Deputy Head"], ["teacher", "Teacher"], ["administrative", "Administrative"]] as const;

export function WorldwideJobs({ countries, defaultCountry }: { countries: string[]; defaultCountry: string }) {
  const [form, setForm] = useState({ category: "principal", country: countries.includes(defaultCountry) ? defaultCountry : "United States", city: "", keywords: "" });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function search(nextPage = 1) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ ...form, page: String(nextPage) });
      const res = await fetch(`/api/jobs/global?${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed.");
      setResult(data);
      if (nextPage !== page) window.scrollTo({ top: 0, behavior: "smooth" });
      setPage(nextPage);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); search(1); }} className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.9fr_1fr_auto] lg:items-end">
        <div>
          <label className="label">Role</label>
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Country</label>
          <select className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
            {countries.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">City (optional)</label>
          <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Dubai" />
        </div>
        <div>
          <label className="label">Subject / keywords</label>
          <input className="input" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="e.g. Mathematics, IB, CBSE" />
        </div>
        <button className="btn-primary h-[42px]" disabled={loading}>
          {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Search
        </button>
      </form>

      <p className="mb-5 flex items-start gap-2 text-xs text-ink-900/55">
        <Globe size={14} className="mt-0.5 shrink-0" />
        Google Gemini searches job sites, school websites and recruiters worldwide in real time. You apply on the employer&apos;s own site; always check the details there before applying.
      </p>

      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      {loading && !result && <p className="flex items-center gap-2 text-sm text-ink-900/60"><LoaderCircle size={16} className="animate-spin" /> Gemini is searching the web for live vacancies… this can take up to 40 seconds.</p>}

      {result && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-900/60">
            <span>{result.jobs.length} live vacanc{result.jobs.length === 1 ? "y" : "ies"} · found by Google Gemini with Google Search{result.cached ? " · updated in the last few hours" : ""}</span>
            {loading && <LoaderCircle size={15} className="animate-spin" />}
          </div>
          {result.jobs.length === 0 ? (
            <div className="card px-6 py-10 text-center text-sm text-ink-900/60">{result.note ?? "No live vacancies found. Try another city, a broader keyword or a nearby country."}</div>
          ) : (
            <div className="space-y-3">
              {result.jobs.map((j, i) => (
                <article key={`${j.url}-${i}`} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-bold">{j.title}</h3>
                      {j.employer && <p className="flex items-center gap-1.5 text-sm text-ink-900/65"><Building2 size={13} /> {j.employer}</p>}
                    </div>
                    <span className="chip shrink-0">{j.source}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {j.location && <span className="chip"><MapPin size={12} /> {j.location}</span>}
                    {j.salary && <span className="chip bg-emerald-50 text-emerald-700"><Wallet size={12} /> {j.salary}</span>}
                    {j.employmentType && <span className="chip"><Briefcase size={12} /> {j.employmentType}</span>}
                    {j.posted && <span className="chip"><CalendarDays size={12} /> Posted {j.posted}</span>}
                    {j.closing && <span className="chip bg-amber-50 text-amber-800"><CalendarClock size={12} /> Closes {j.closing}</span>}
                  </div>
                  {j.summary && <p className="mt-3 text-sm leading-relaxed text-ink-900/75">{j.summary}</p>}
                  {j.requirements && <p className="mt-2 text-sm text-ink-900/65"><b className="font-semibold text-ink-900/80">Requirements:</b> {j.requirements}</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <a href={j.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-primary btn-sm w-fit">
                      Apply <ExternalLink size={13} />
                    </a>
                    {j.sourceUrl && (
                      <a href={j.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost btn-sm w-fit">
                        View advert <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          {result.jobs.length > 0 && (
            <div className="mt-5 flex justify-center gap-2">
              {page > 1 && <button className="btn-ghost" disabled={loading} onClick={() => search(page - 1)}>← Previous</button>}
              {page < 3 && <button className="btn-ghost" disabled={loading} onClick={() => search(page + 1)}>More results →</button>}
            </div>
          )}
          {result.searchWidget && (
            <iframe
              title="Google Search suggestions"
              srcDoc={result.searchWidget}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              className="mt-5 h-20 w-full rounded-xl border-0"
            />
          )}
        </>
      )}
    </div>
  );
}
