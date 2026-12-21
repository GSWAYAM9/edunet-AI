"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Globe, LoaderCircle, MapPin, Wallet } from "lucide-react";

type Job = { title: string; employer: string | null; location: string | null; salary: string | null; posted: string | null; url: string; source: string };

/** Job Discovery AI: live vacancies from permitted external sources, for this member's role and country. */
export function LiveMatches({ category, country, keywords }: { category: string; country: string; keywords: string }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const qs = new URLSearchParams({ category, country, ...(keywords ? { keywords } : {}) });
    fetch(`/api/jobs/global?${qs}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Live search unavailable");
        setJobs(j.jobs ?? []);
      })
      .catch((e) => setError(e.message));
  }, [category, country, keywords]);

  if (error) return <p className="card px-5 py-4 text-sm text-ink-900/60">{error}</p>;
  if (!jobs) return <p className="flex items-center gap-2 text-sm text-ink-900/60"><LoaderCircle size={16} className="animate-spin" /> Finding live vacancies in {country}…</p>;
  if (!jobs.length) return <p className="card px-5 py-4 text-sm text-ink-900/60">No live vacancies for your profile in {country} right now.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {jobs.slice(0, 8).map((j, i) => (
        <article key={j.url + i} className="card flex flex-col p-4">
          <p className="font-semibold leading-snug">{j.title}</p>
          {j.employer && <p className="text-sm text-ink-900/60">{j.employer}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {j.location && <span className="chip"><MapPin size={12} /> {j.location}</span>}
            {j.salary && <span className="chip bg-emerald-50 text-emerald-700"><Wallet size={12} /> {j.salary}</span>}
            <span className="chip"><Globe size={12} /> {j.source}</span>
          </div>
          <a href={j.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost btn-sm mt-auto w-fit pt-2">View &amp; apply <ExternalLink size={12} /></a>
        </article>
      ))}
    </div>
  );
}
