"use client";
import { useRef, useState } from "react";
import { STATES } from "@/lib/regions";
import { Briefcase, Building2, CalendarClock, CalendarDays, ExternalLink, Globe, LoaderCircle, MapPin, Search, Wallet } from "lucide-react";

type Job = { title: string; employer: string | null; location: string | null; salary: string | null; employmentType?: string | null; posted: string | null; closing?: string | null; summary: string | null; requirements?: string | null; url: string; listing?: boolean; sourceUrl?: string | null; source: string };
type Result = { jobs: Job[]; searchWidget?: string | null; cached: boolean; done: number; failed: number; error?: string };

const LANES_PER_PAGE = 5;
const LANE_NAMES = ["Major job boards", "LinkedIn & Indeed", "School career pages", "Government & public schools", "Education recruiters",
  "Job boards (other titles)", "LinkedIn, Indeed & Glassdoor", "School groups", "Posted this week", "Newspapers & associations",
  "Regional job sites", "Curriculum-specific schools", "International & private schools", "Last 30 days", "Job boards (deeper)"];
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const CATS = [["principal", "Principal / Head of School"], ["vice-principal", "Vice Principal / Deputy Head"], ["teacher", "Teacher"], ["administrative", "Administrative"]] as const;

export function WorldwideJobs({ countries, defaultCountry }: { countries: string[]; defaultCountry: string }) {
  const [form, setForm] = useState({ category: "principal", country: countries.includes(defaultCountry) ? defaultCountry : "United States", state: "", city: "", keywords: "" });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);
  const states = STATES[form.country];

  /** Runs the page's lanes in parallel; each lane's vacancies are added as soon as it finishes. */
  async function search(nextPage = 1) {
    const id = ++run.current;
    setLoading(true);
    setError(null);
    setPage(nextPage);
    const seen = new Set<string>();
    let acc: Result = { jobs: [], searchWidget: null, cached: true, done: 0, failed: 0 };
    setResult(acc);
    if (nextPage > 1) window.scrollTo({ top: 0, behavior: "smooth" });
    const first = (nextPage - 1) * LANES_PER_PAGE + 1;
    await Promise.all(
      Array.from({ length: LANES_PER_PAGE }, async (_, i) => {
        const qs = new URLSearchParams({ ...form, lane: String(first + i) });
        let data: { jobs?: Job[]; searchWidget?: string | null; cached?: boolean; error?: string } = {};
        let ok = false;
        try {
          const res = await fetch(`/api/jobs/global?${qs}`);
          data = await res.json();
          ok = res.ok;
        } catch {
          data = { error: "Network error." };
        }
        if (id !== run.current) return; // a newer search started
        const fresh = (data.jobs ?? []).filter((j) => {
          const k = `${norm(j.title)}|${norm(j.employer)}`;
          const u = j.url.split("#")[0];
          if (seen.has(k) || seen.has(u)) return false;
          seen.add(k);
          seen.add(u);
          return true;
        });
        acc = {
          jobs: [...acc.jobs, ...fresh],
          searchWidget: acc.searchWidget ?? data.searchWidget ?? null,
          cached: acc.cached && Boolean(data.cached),
          done: acc.done + 1,
          failed: acc.failed + (ok ? 0 : 1),
          error: ok ? acc.error : data.error ?? acc.error,
        };
        setResult(acc);
      }),
    );
    if (id !== run.current) return;
    if (acc.failed === LANES_PER_PAGE) setError(acc.error ?? "Search failed.");
    setLoading(false);
  }

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); search(1); }} className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.15fr_1fr_1fr_0.9fr_1fr_auto] xl:items-end">
        <div>
          <label className="label">Role</label>
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Country</label>
          <select className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value, state: "", city: "" })}>
            {countries.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">State / region (optional)</label>
          {states ? (
            <select className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
              <option value="">All of {form.country}</option>
              {states.map((st) => <option key={st}>{st}</option>)}
            </select>
          ) : (
            <input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Any" />
          )}
        </div>
        <div>
          <label className="label">City (optional)</label>
          <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={form.country === "India" ? "e.g. Bengaluru" : form.country === "United Arab Emirates" ? "e.g. Dubai" : "e.g. city or town"} />
        </div>
        <div>
          <label className="label">Subject / keywords</label>
          <input className="input" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="e.g. Mathematics, IB, CBSE" />
        </div>
        <button className="btn-primary h-[42px] sm:col-span-2 lg:col-span-1" disabled={loading}>
          {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Search
        </button>
      </form>

      <p className="mb-5 flex items-start gap-2 text-xs text-ink-900/55">
        <Globe size={14} className="mt-0.5 shrink-0" />
        Each search runs 5 live Google searches at once (job boards, LinkedIn &amp; Indeed, school career pages, government schools and recruiters), and &ldquo;More results&rdquo; searches 10 more kinds of source. You apply on the employer&apos;s own site; always check the details there before applying.
      </p>

      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}

      {result && (
        <>
          <div className="mb-3 text-sm text-ink-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <b className="text-ink-900">{result.jobs.length}</b> live vacanc{result.jobs.length === 1 ? "y" : "ies"}
                {page > 1 ? ` · page ${page}` : ""} · found by Google Gemini with Google Search{!loading && result.cached ? " · updated in the last few hours" : ""}
              </span>
              {loading && <span className="flex items-center gap-1.5"><LoaderCircle size={15} className="animate-spin" /> Searching {result.done}/{LANES_PER_PAGE} sources…</span>}
            </div>
            {loading && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Array.from({ length: LANES_PER_PAGE }, (_, i) => LANE_NAMES[(page - 1) * LANES_PER_PAGE + i]).map((n) => <span key={n} className="chip">{n}</span>)}
              </div>
            )}
            {loading && (
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-2"><div className="h-full bg-gold-500 transition-all" style={{ width: `${(result.done / LANES_PER_PAGE) * 100}%` }} /></div>
            )}
          </div>
          {result.jobs.length === 0 ? (
            loading ? (
              <div className="card flex items-center justify-center gap-2 px-6 py-10 text-sm text-ink-900/60"><LoaderCircle size={16} className="animate-spin" /> Searching the web for live vacancies… results appear here as each source finishes (usually within a minute; some sources take up to two).</div>
            ) : (
              <div className="card px-6 py-10 text-center text-sm text-ink-900/60">No live vacancies found for this search. Try another state or city, a broader keyword, or &ldquo;More results&rdquo;.</div>
            )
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
                      {j.listing ? `Find it on ${j.source}` : "Apply"} <ExternalLink size={13} />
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
          {!loading && (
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
