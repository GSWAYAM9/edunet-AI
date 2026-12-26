"use client";
import { useState } from "react";
import { Building2, CalendarClock, CalendarDays, ExternalLink, Globe, Hash, LoaderCircle, MapPin, Package, Search, Wallet } from "lucide-react";

type Tender = {
  title: string; buyer: string | null; location: string | null; value: string | null; quantity: string | null;
  published: string | null; deadline: string | null; reference: string | null; description: string | null;
  eligibility: string | null; url: string; sourceUrl: string | null; source: string;
};
type Result = { tenders: Tender[]; searchWidget?: string | null; cached?: boolean; note?: string };

export function WorldwideTenders({ categories, countries, defaultCategory }: { categories: string[]; countries: string[]; defaultCategory: string }) {
  const [form, setForm] = useState({ category: categories.includes(defaultCategory) ? defaultCategory : categories[0], country: "Worldwide", keywords: "" });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function search(nextPage = 1) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ ...form, page: String(nextPage) });
      const res = await fetch(`/api/tenders/global?${qs}`);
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
      <form onSubmit={(e) => { e.preventDefault(); search(1); }} className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.1fr_1fr_1.3fr_auto] lg:items-end">
        <div>
          <label className="label">Your category</label>
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Country</label>
          <select className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
            <option>Worldwide</option>
            {countries.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Product / keywords (optional)</label>
          <input className="input" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="e.g. interactive panels, CCTV, desks" />
        </div>
        <button className="btn-primary h-[42px]" disabled={loading}>
          {loading ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Search
        </button>
      </form>

      <p className="mb-5 flex items-start gap-2 text-xs text-ink-900/55">
        <Globe size={14} className="mt-0.5 shrink-0" />
        Google Gemini searches government tender portals, school district and university bid pages and tender sites worldwide in real time.
        You bid on the buyer&apos;s own portal; always check the full notice, deadline and documents there before bidding.
      </p>

      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      {loading && !result && <p className="flex items-center gap-2 text-sm text-ink-900/60"><LoaderCircle size={16} className="animate-spin" /> Gemini is searching tender portals worldwide… this can take up to 40 seconds.</p>}
      {!result && !loading && !error && (
        <div className="card px-6 py-10 text-center text-sm text-ink-900/60">
          Pick your category and press <b>Search</b> to find open school and university tenders, RFPs and RFQs around the world.
        </div>
      )}

      {result && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-900/60">
            <span>{result.tenders.length} open tender{result.tenders.length === 1 ? "" : "s"} · found by Google Gemini with Google Search{result.cached ? " · updated in the last few hours" : ""}</span>
            {loading && <LoaderCircle size={15} className="animate-spin" />}
          </div>
          {result.tenders.length === 0 ? (
            <div className="card px-6 py-10 text-center text-sm text-ink-900/60">{result.note ?? "No open tenders found. Try another category, a broader keyword or Worldwide."}</div>
          ) : (
            <div className="space-y-3">
              {result.tenders.map((t, i) => (
                <article key={`${t.url}-${i}`} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="chip">{form.category}</span>
                      <h3 className="mt-2 font-bold">{t.title}</h3>
                      {t.buyer && <p className="flex items-center gap-1.5 text-sm text-ink-900/65"><Building2 size={13} /> {t.buyer}</p>}
                    </div>
                    <span className="chip shrink-0">{t.source}</span>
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
                      View tender &amp; bid <ExternalLink size={13} />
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
          {result.tenders.length > 0 && (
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
