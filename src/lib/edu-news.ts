import "server-only";
import { query, queryOne } from "./db";
import { gemini, GEMINI_MODEL } from "./gemini";
import { resolveRedirect } from "./global-jobs";

/**
 * Education news for the feed. A few times a day Gemini searches Google for the latest school, college/university and
 * education-policy news worldwide. Only stories backed by a real Google search result are kept, and each link is
 * followed to the real article page. Everyone sees the same saved stories, so cost doesn't grow with members.
 */

export type NewsItem = {
  id: number; title: string; summary: string | null; source: string | null; url: string;
  region: string | null; category: "school" | "higher-ed" | "policy"; published: string | null; fetched_at: string;
};

const REFRESH_HOURS = 4;
const KEEP = 300;
const GROUNDING = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;

const BEATS: { category: NewsItem["category"]; brief: string }[] = [
  { category: "school", brief: "school education (K-12): schools, teachers, principals, curriculum, exams and boards (e.g. CBSE, IB, Cambridge, state boards), edtech in classrooms, student wellbeing" },
  { category: "higher-ed", brief: "college and university education: admissions, rankings, research, international students, scholarships, campus news, higher-education funding" },
  { category: "policy", brief: "education policy and government decisions about schools and universities, from India, the US, the UK, the Middle East, Asia, Africa, Europe and elsewhere" },
];

export async function latestNews(limit = 20, offset = 0) {
  return query<NewsItem>(
    `SELECT id, title, summary, source, url, region, category, published, fetched_at FROM education_news
     ORDER BY fetched_at DESC, id DESC LIMIT $1 OFFSET $2`, [limit, offset]);
}

/** When someone taps Refresh, news this old is fetched again (shared by everyone, so it costs at most one round an hour). */
const MANUAL_MINUTES = 60;

/** True (and claims the refresh) if news is older than the interval (REFRESH_HOURS by default). Only one request wins the claim. */
export async function claimRefresh(minutes = REFRESH_HOURS * 60): Promise<boolean> {
  if (!process.env.GEMINI_API_KEY) return false;
  const row = await queryOne<{ key: string }>(
    `INSERT INTO app_meta (key, done_at) VALUES ('edu_news_refresh', now())
     ON CONFLICT (key) DO UPDATE SET done_at = now()
       WHERE app_meta.done_at < now() - ($1 || ' minutes')::interval
     RETURNING key`, [String(minutes)]);
  return Boolean(row);
}

const clean = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const dash = (s: string | undefined) => (s && !/^(-|–|n\/?a|unknown)$/i.test(s.trim()) ? clean(s) : null);
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

async function fetchBeat(beat: (typeof BEATS)[number]) {
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Use Google Search to find the latest news about ${beat.brief}, from around the world.
Today is ${today}. Only stories published in the last 7 days, from real news outlets or official sources.
Make it global: at most 2 stories from the United States; include India and several other regions (UK and Europe, Middle East, Asia-Pacific, Africa, the Americas) — search each region separately if needed.
Never invent a story, date or link. Output up to 8 stories, each as exactly two lines and nothing else:
NEWS: <headline> | <outlet name> | <country or region> | <publication date, or -> | <link to the article>
SUM: <2 sentence neutral summary of the story>`;
  const res = await gemini().models.generateContent({
    model: process.env.GEMINI_SEARCH_MODEL || GEMINI_MODEL,
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: AbortSignal.timeout(40_000) },
  });

  const items: { title: string; source: string | null; region: string | null; published: string | null; link: string; summary: string | null }[] = [];
  for (const raw of (res.text ?? "").split("\n")) {
    const l = raw.trim().replace(/^[-*\d.)\s]+(?=\**(NEWS|SUM):)/i, "");
    const m = l.match(/^\**(NEWS|SUM):\**\s*(.*)$/i);
    if (!m) continue;
    if (m[1].toUpperCase() === "NEWS") {
      const f = m[2].split("|").map((x) => x.trim());
      const link = (m[2].match(/https?:\/\/[^\s|)>\]]+/) ?? [])[0];
      if (f[0] && link) items.push({ title: clean(f[0]).slice(0, 220), source: dash(f[1]), region: dash(f[2]), published: dash(f[3]), link, summary: null });
    } else if (items.length) items[items.length - 1].summary = clean(m[2]).slice(0, 600);
  }

  // Keep only stories whose link is Google's own search-result link (proof Gemini really found it), or that the grounding
  // metadata lists. Follow each link to the real article address.
  const chunkUris = new Set((res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).map((c) => c.web?.uri).filter(Boolean) as string[]);
  const kept = items.filter((i) => GROUNDING.test(i.link) || chunkUris.has(i.link));
  const resolved = await Promise.all(kept.map(async (i) => ({ ...i, url: await resolveRedirect(i.link) })));
  return resolved.filter((i) => /^https?:\/\//.test(i.url) && !/vertexaisearch/.test(i.url)).map((i) => ({ ...i, category: beat.category }));
}

/** Searches all beats and saves new stories. Safe to run in the background. */
export async function refreshNews(): Promise<{ added: number; found: number }> {
  const results = await Promise.allSettled(BEATS.map(fetchBeat));
  let added = 0, found = 0;
  const lists: Awaited<ReturnType<typeof fetchBeat>>[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") lists.push(r.value);
    else console.error("[edu-news] beat failed", (r.reason as Error)?.message?.slice(0, 300));
  }
  // Mix school, university and policy stories, then insert oldest-first so the feed shows them interleaved.
  const mixed: Awaited<ReturnType<typeof fetchBeat>> = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  for (const n of mixed.reverse()) {
    found++;
    const row = await queryOne<{ id: number }>(
      `INSERT INTO education_news (title, summary, source, url, region, category, published)
       SELECT $1,$2,$3,$4,$5,$6,$7 WHERE NOT EXISTS (SELECT 1 FROM education_news WHERE lower(title)=lower($1))
       ON CONFLICT (url) DO NOTHING RETURNING id`,
      [n.title, n.summary, n.source ?? host(n.url), n.url, n.region, n.category, n.published]);
    if (row) added++;
  }
  await query(`DELETE FROM education_news WHERE id NOT IN (SELECT id FROM education_news ORDER BY fetched_at DESC, id DESC LIMIT ${KEEP})`);
  // Nothing came back (e.g. a quota hiccup): allow another try in about 15 minutes instead of waiting hours.
  if (!found) await query(`UPDATE app_meta SET done_at = now() - interval '${REFRESH_HOURS} hours' + interval '15 minutes' WHERE key='edu_news_refresh'`);
  console.log("[edu-news] refreshed", JSON.stringify({ found, added }));
  return { added, found };
}

/**
 * Refreshes in the background after the response is sent, if the news is due.
 * manual = someone tapped Refresh: news older than an hour is fetched again. Returns true if a fetch started.
 */
export async function refreshIfDue(schedule: (task: () => Promise<unknown>) => void, manual = false): Promise<boolean> {
  try {
    if (await claimRefresh(manual ? MANUAL_MINUTES : undefined)) {
      schedule(() => refreshNews().catch((e) => console.error("[edu-news] refresh failed", (e as Error).message)));
      return true;
    }
  } catch (e) {
    console.error("[edu-news] claim failed", (e as Error).message);
  }
  return false;
}
