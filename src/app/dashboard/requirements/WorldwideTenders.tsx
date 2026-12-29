"use client";
import { useRef, useState } from "react";
import { STATES } from "@/lib/regions";
import { Building2, CalendarClock, CalendarDays, ExternalLink, Globe, Hash, LoaderCircle, MapPin, Package, Search, Wallet } from "lucide-react";

type Tender = {
  title: string; buyer: string | null; location: string | null; value: string | null; quantity: string | null;
  published: string | null; deadline: string | null; reference: string | null; description: string | null;
  eligibility: string | null; url: string; listing?: boolean; sourceUrl: string | null; source: string;
};
type Result = { tenders: Tender[]; searchWidget?: string | null; cached: boolean; done: number; failed: number; error?: string };

const LANES_PER_PAGE = 5;
const WORLD_LANES = ["India", "Middle East & Africa", "UK, Ireland & Europe", "US & Canada", "Australia, NZ & Asia",
  "India aggregators", "Middle East & Africa aggregators", "Europe frameworks", "US & Canada RFP sites", "Donor-funded projects",
  "Last 14 days", "Universities", "Private school groups", "Latin America", "Global aggregators"];
const COUNTRY_LANES = ["National portals", "State & local portals", "Schools, districts & universities", "Tender aggregators", "Last 30 days",
  "National portals (other wording)", "Local portals (other wording)", "Universities & colleges", "Donor-funded projects", "Aggregators (other wording)",
  "Private school groups", "AMC & rate contracts", "Last 7 days", "Municipal education tenders", "Other sources"];
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function WorldwideTenders({ categories, countries, defaultCategory }: { categories: string[]; countries: string[]; defaultCategory: string }) {
  const [form, setForm] = useState({ category: categories.includes(defaultCategory) ? defaultCategory : categories[0], custom: "", country: "Worldwide", state: "", city: "", keywords: "" });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(form);
  const run = useRef(0);
  const worldwide = form.country === "Worldwide";
  const states = STATES[form.country];
  const laneNames = searched.country === "Worldwide" ? WORLD_LANES : COUNTRY_LANES;

  /** Runs the page's 5 lanes in parallel; each lane's tenders are added as soon as it finishes. */
  async function search(nextPage = 1) {
    const id = ++run.current;
    setLoading(true);
    setError(null);
    setPage(nextPage);
    setSearched(form);
    const seen = new Set<string>();
    let acc: Result = { tenders: [], searchWidget: null, cached: true, done: 0, failed: 0 };
    setResult(acc);
    if (nextPage > 1) window.scrollTo({ top: 0, behavior: "smooth" });
    const first = (nextPage - 1) * LANES_PER_PAGE + 1;
    await Promise.all(
      Array.from({ length: LANES_PER_PAGE }, async (_, i) => {
        const qs = new URLSearchParams({ ...form, lane: String(first + i) });
        let data: { tenders?: Tender[]; searchWidget?: string | null; cached?: boolean; error?: string } = {};
        let ok = false;
        try {
          const res = await fetch(`/api/tenders/global?${qs}`);
          data = await res.json();
          ok = res.ok;
        } catch {
          data = { error: "Network error." };
        }
        if (id !== run.current) return;
        const fresh = (data.tenders ?? []).filter((t) => {
          const k = `${norm(t.title)}|${norm(t.buyer)}`;
          const r = t.reference ? `ref:${norm(t.reference)}` : "";
          if (seen.has(k) || (r && seen.has(r))) return false;
          seen.add(k);
          if (r) seen.add(r);
          return true;
        });
        acc = {
          tenders: [...acc.tenders, ...fresh],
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
      <form onSubmit={(e) => { e.preventDefault(); search(1); }} className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.1fr_1fr_1fr_0.9fr_1.2fr_auto] xl:items-end">
        <div>
          <label className="label">Your category</label>
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          {form.category === "Other" && (
            <input
              className="input mt-2"
              value={form.custom}
              onChange={(e) => setForm({ ...form, custom: e.target.value })}
              placeholder="Type your category, e.g. solar panels"
              maxLength={80}
              required
              autoFocus
              aria-label="Your category"
            />
          )}
        </div>
        <div>
          <label className="label">Country</label>
          <select className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value, state: "", city: "" })}>
            <option>Worldwide</option>
            {countries.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">State / region (optional)</label>
          {states ? (
            <select className="input" value={form.state} disabled={worldwide} onChange={(e) => setForm({ ...form, state: e.target.value })}>
              <option value="">All of {form.country}</option>
              {states.map((st) => <option key={st}>{st}</option>)}
            </select>
          ) : (
            <input className="input" value={form.state} disabled={worldwide} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder={worldwide ? "Pick a country first" : "Any"} />
          )}
        </div>
        <div>
          <label className="label">City (optional)</label>
          <input className="input" value={form.city} disabled={worldwide} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={worldwide ? "Pick a country first" : "e.g. Pune"} />
        </div>
        <div>
          <label className="label">Product / keywords (optional)</label>
          <input className="input" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="e.g. interactive panels, CCTV, desks" />
        </div>
        <button className="btn-primary h-[42px] sm:col-span-2 lg:col-span-1" disabled={loading}>
          {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Search
        </button>
      </form>

      <p className="mb-5 flex items-start gap-2 text-xs text-ink-900/55">
        <Globe size={14} className="mt-0.5 shrink-0" />
        Each search runs 5 live Google searches at once (national and state tender portals, school and university bid pages and tender aggregators, or 5 world regions for Worldwide), and &ldquo;More results&rdquo; searches 10 more kinds of source.
        You bid on the buyer&apos;s own portal; always check the full notice, deadline and documents there before bidding.
      </p>

      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      {!result && !loading && !error && (
        <div className="card px-6 py-10 text-center text-sm text-ink-900/60">
          Pick your category and press <b>Search</b> to find open school and university tenders, RFPs and RFQs around the world.
        </div>
      )}

      {result && (
        <>
          <div className="mb-3 text-sm text-ink-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <b className="text-ink-900">{result.tenders.length}</b> open tender{result.tenders.length === 1 ? "" : "s"}
                {page > 1 ? ` · page ${page}` : ""} · found by Google Gemini with Google Search{!loading && result.cached ? " · updated in the last few hours" : ""}
              </span>
              {loading && <span className="flex items-center gap-1.5"><LoaderCircle size={15} className="animate-spin" /> Searching {result.done}/{LANES_PER_PAGE} sources…</span>}
            </div>
            {loading && (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {laneNames.slice((page - 1) * LANES_PER_PAGE, page * LANES_PER_PAGE).map((n) => <span key={n} className="chip">{n}</span>)}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-2"><div className="h-full bg-gold-500 transition-all" style={{ width: `${(result.done / LANES_PER_PAGE) * 100}%` }} /></div>
              </>
            )}
          </div>
          {result.tenders.length === 0 ? (
            loading ? (
              <div className="card flex items-center justify-center gap-2 px-6 py-10 text-sm text-ink-900/60"><LoaderCircle size={16} className="animate-spin" /> Searching tender portals… results appear here as each source finishes (usually within a minute; some sources take up to two).</div>
            ) : (
              <div className="card px-6 py-10 text-center text-sm text-ink-900/60">No open tenders found for this search. Try a broader keyword, another state or country, or &ldquo;More results&rdquo;.</div>
            )
          ) : (
            <div className="space-y-3">
              {result.tenders.map((t, i) => (
                <article key={`${t.url}-${i}`} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="chip">{searched.category === "Other" && searched.custom.trim() ? searched.custom.trim() : searched.category}</span>
                      <h3 className="mt-2 font-bold">{t.title}</h3>
                      {t.buyer && <p className="flex items-center gap-1.5 text-sm text-ink-900/65"><Building2 size={13} /> {t.buyer}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t.location && <span className="chip"><MapPin size={12} /> {t.location}</span>}
                    {t.value && <span className="chip bg-emerald-50 text-emerald-700"><Wallet size={12} /> {t.value}</span>}
                    {t.quantity && <span className="chip"><Package size={12} /> Qty {t.quantity}</span>}
                    {t.published && <span className="chip"><CalendarDays size={12} /> Published {t.published}</span>}
                    {t.deadline && <span className="chip bg-amber-50 text-amber-800"><CalendarClock size={12} /> Bids close {t.deadline}</span>}
                    {t.reference && <span className="chip"><Hash size={12} /> {t.reference}</span>}
                  </div>
                  {t.description && <p className="mt-3 text-sm leading-relaxed text-ink-900/75">{t.description}</p>}
                  {t.eligibility && <p className="mt-2 text-sm text-ink-900/65"><b className="font-semibold text-ink-900/80">How to bid:</b> {t.eligibility}</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <a href={t.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-primary btn-sm w-fit">
                      {t.listing ? "View tender listing" : <>View tender &amp; bid</>} <ExternalLink size={13} />
                    </a>
                    {t.sourceUrl && (
                      <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost btn-sm w-fit">
                        Source page <ExternalLink size={13} />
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
            <iframe title="Google Search suggestions" srcDoc={result.searchWidget} sandbox="allow-popups allow-popups-to-escape-sandbox" className="mt-5 h-20 w-full rounded-xl border-0" />
          )}
        </>
      )}
    </div>
  );
}
