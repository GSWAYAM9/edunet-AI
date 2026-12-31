"use client";
import { ExternalLink, Globe2, GraduationCap, Landmark, School } from "lucide-react";

export type News = {
  id: number; title: string; summary: string | null; source: string | null; url: string;
  region: string | null; category: "school" | "higher-ed" | "policy"; published: string | null; fetched_at: string;
};

const CAT = {
  school: { label: "School education", icon: School, cls: "bg-sky-50 text-sky-800" },
  "higher-ed": { label: "Colleges & universities", icon: GraduationCap, cls: "bg-indigo-50 text-indigo-800" },
  policy: { label: "Education policy", icon: Landmark, cls: "bg-amber-50 text-amber-800" },
} as const;

/** One education news story in the feed. */
/** The publisher to show; search-tool names (not real outlets) are replaced by the article's website. */
function outlet(n: { source: string | null; url: string }) {
  if (n.source && !/vertex|google|gemini|search/i.test(n.source)) return n.source;
  try { return new URL(n.url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

export function NewsCard({ n }: { n: News }) {
  const c = CAT[n.category] ?? CAT.school;
  const Icon = c.icon;
  return (
    <article className="card overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-ink-900/5 bg-gradient-to-r from-ink-900 to-ink-700 px-4 py-2 text-xs font-semibold text-white">
        <Globe2 size={14} className="text-gold-300" /> Education News
        <span className="ml-auto font-normal text-white/70">{[n.region, n.published].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="space-y-2 px-4 py-3.5">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${c.cls}`}><Icon size={12} /> {c.label}</span>
        <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="block text-[1.05rem] font-semibold leading-snug text-ink-900 hover:text-gold-600 hover:underline">{n.title}</a>
        {n.summary && <p className="text-sm leading-relaxed text-ink-900/75">{n.summary}</p>}
        <div className="flex items-center justify-between pt-1">
          <span className="truncate text-xs text-ink-900/50">{outlet(n)}</span>
          <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-gold-600 hover:underline">Read full story <ExternalLink size={13} /></a>
        </div>
      </div>
    </article>
  );
}
