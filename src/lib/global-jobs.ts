import "server-only";
import { createHash } from "node:crypto";
import { query, queryOne } from "./db";
import { gemini, GEMINI_MODEL } from "./gemini";

/**
 * Live vacancies from outside the platform, found by Gemini with Google Search grounding.
 * Only vacancies that Gemini ties to a real search result (grounding chunk) are kept, so nothing is invented.
 * Apply links are checked: a link is used only if it is on a site Google Search actually returned and doesn't 404;
 * otherwise the job's source page is linked instead. Results are cached for 6 hours to keep API usage low.
 */

export type JobCategory = "principal" | "vice-principal" | "teacher" | "administrative";
export type GlobalJob = {
  title: string;
  employer: string | null;
  location: string | null;
  salary: string | null;
  employmentType: string | null;
  posted: string | null;
  closing: string | null;
  summary: string | null; // job description
  requirements: string | null;
  url: string; // where to apply
  sourceUrl: string | null; // the page the vacancy was found on
  source: string;
};
export type GlobalSearch = {
  provider: "web";
  jobs: GlobalJob[];
  searchWidget?: string | null; // Google Search suggestions (must be shown with grounded results)
  cached?: boolean;
  note?: string;
  diag?: Record<string, unknown>; // admin-only troubleshooting info (stripped for everyone else)
};
export type GlobalParams = { category: JobCategory; country: string; city?: string; keywords?: string; page?: number };

export const GLOBAL_COUNTRIES = [
  "United States", "United Kingdom", "Canada", "Australia", "New Zealand", "Ireland", "India", "United Arab Emirates",
  "Saudi Arabia", "Qatar", "Oman", "Kuwait", "Bahrain", "Singapore", "Malaysia", "Hong Kong", "Japan", "South Korea",
  "China", "Thailand", "Vietnam", "Indonesia", "Germany", "France", "Netherlands", "Belgium", "Switzerland", "Austria",
  "Italy", "Spain", "Poland", "South Africa", "Kenya", "Nigeria", "Egypt", "Brazil", "Mexico",
];

export const MAX_PAGES = 3;

const ROLE_LABEL: Record<JobCategory, string> = {
  principal: "principal / head of school", "vice-principal": "vice principal / deputy head", teacher: "teacher", administrative: "school administrative / office staff",
};

/** Each "page" searches a different kind of source, so "More results" brings genuinely new vacancies. */
const PAGE_FOCUS = [
  "Search major job boards and education job sites (for example LinkedIn Jobs, Indeed, TES, Naukri, Bayt, GulfTalent, SchoolSpring, Seek, TeachAway, Search Associates).",
  "Search schools' own careers / vacancies pages, school group career sites and government or district school job portals.",
  "Search education recruitment agencies and international school recruitment sites, and newer postings not on the biggest job boards.",
];

const TTL_HOURS = 6;

// Create the cache table on first use, so this works even before `npm run db:migrate` is re-run.
let cacheReady: Promise<unknown> | null = null;
const ensureCache = () =>
  (cacheReady ??= query(`CREATE TABLE IF NOT EXISTS ext_job_cache (key TEXT PRIMARY KEY, data JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`).catch((e) => {
    cacheReady = null;
    throw e;
  }));
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim() : "");
const dash = (v: string | undefined) => (v && !/^(-|–|n\/?a|not (stated|specified|listed|given|disclosed)|unknown|none)$/i.test(v) ? v : null);
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };

export async function searchGlobalJobs(p: GlobalParams): Promise<GlobalSearch> {
  const params = {
    category: p.category,
    country: p.country.trim(),
    city: (p.city ?? "").trim().slice(0, 60),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    page: Math.min(Math.max(p.page ?? 1, 1), MAX_PAGES),
  };
  const key = createHash("sha256").update(JSON.stringify({ v: 5, ...params }).toLowerCase()).digest("hex");

  await ensureCache();
  const cached = await queryOne<{ data: GlobalSearch }>(
    `SELECT data FROM ext_job_cache WHERE key=$1 AND fetched_at > now() - ($2 || ' hours')::interval`,
    [key, String(TTL_HOURS)],
  );
  if (cached) return { ...cached.data, cached: true };

  const result = await fromWeb(params);
  if (result.jobs.length) {
    await query(
      `INSERT INTO ext_job_cache (key, data, fetched_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, fetched_at=now()`,
      [key, JSON.stringify({ ...result, diag: undefined })],
    );
  }
  return result;
}

/** Google's grounding links are redirects; follow one hop to get the real page address. */
export async function resolveRedirect(uri: string): Promise<string> {
  if (!/vertexaisearch\.cloud\.google\.com/.test(uri)) return uri;
  try {
    const r = await fetch(uri, { redirect: "manual", signal: AbortSignal.timeout(5_000), cache: "no-store" });
    const loc = r.headers.get("location");
    return loc && /^https?:\/\//.test(loc) ? loc : uri;
  } catch {
    return uri;
  }
}

/** True unless the page clearly doesn't exist. Job sites often block bots (403 etc.), which still counts as "exists". */
export async function linkWorks(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, {
      method: "GET", redirect: "follow", signal: AbortSignal.timeout(6_000), cache: "no-store",
      headers: { "user-agent": "Mozilla/5.0 (compatible; EduConnectJobCheck/1.0)", accept: "text/html" },
    });
    r.body?.cancel().catch(() => {});
    return r.status !== 404 && r.status !== 410;
  } catch {
    return true; // timeouts / network blocks: can't tell, so don't throw the link away
  }
}

type Draft = { fields: string[]; desc: string; req: string; lines: string[] };

async function fromWeb(p: Required<GlobalParams>): Promise<GlobalSearch> {
  const place = [p.city, p.country].filter(Boolean).join(", ");
  const role = [p.keywords, ROLE_LABEL[p.category]].filter(Boolean).join(" ");
  const prompt = `Use Google Search to find school job vacancies for: ${role} in ${place}.
Today's date: ${new Date().toISOString().slice(0, 10)}.
${PAGE_FOCUS[p.page - 1]}
Rules:
- Only include vacancies that are currently open (closing date not passed) and advertised on a real web page you found in the search results.
- Never invent a vacancy, salary, date or link. If a detail isn't on the page, write -.
- The apply link must be the exact address of the vacancy or application page as shown in your search results.
List up to 10 vacancies. For each vacancy output exactly these three lines and nothing else:
JOB: <job title> | <school or employer> | <city, country> | <salary as advertised, with currency, or -> | <full-time / part-time / contract, or -> | <date posted, or -> | <closing date, or -> | <apply link>
DESC: <2-3 sentence description of the role and the school, from the advert>
REQ: <key requirements: qualifications, experience, curriculum, or ->
If you find no open vacancies, output exactly: NONE`;

  // Gemini decides for itself whether to search. A reply with no search sources is from memory, so ask again (firmly) once.
  const deadline = Date.now() + 50_000;
  const ask = (text: string) =>
    gemini().models.generateContent({
      model: process.env.GEMINI_SEARCH_MODEL || GEMINI_MODEL,
      contents: text,
      config: { tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: AbortSignal.timeout(Math.max(5_000, Math.min(28_000, deadline - Date.now()))) },
    });
  let res = await ask(prompt);
  let attempts = 1;
  const searched = (r: typeof res) => Boolean(r.candidates?.[0]?.groundingMetadata?.groundingChunks?.length) || /vertexaisearch\.cloud\.google\.com\/grounding-api-redirect/.test(r.text ?? "");
  if (!searched(res) && deadline - Date.now() > 15_000) {
    attempts++;
    res = await ask(`You MUST run Google Search now (several searches if needed) and only report vacancies from the pages it returns. Do not answer from memory.\n\n${prompt}`);
  }

  const md = res.candidates?.[0]?.groundingMetadata;
  const chunks = md?.groundingChunks ?? [];
  const supports = md?.groundingSupports ?? [];

  // Group the reply into vacancies: a JOB line followed by its DESC / REQ lines.
  const drafts: Draft[] = [];
  for (const raw of (res.text ?? "").split("\n")) {
    const l = raw.trim().replace(/^[-*\d.)\s]+(?=\**(JOB|DESC|REQ):)/i, "");
    const m = l.match(/^\**(JOB|DESC|REQ):\**\s*(.*)$/i);
    if (!m) continue;
    const kind = m[1].toUpperCase();
    if (kind === "JOB") drafts.push({ fields: m[2].split("|").map(clean), desc: "", req: "", lines: [l] });
    else if (drafts.length) {
      const d = drafts[drafts.length - 1];
      d.lines.push(l);
      if (kind === "DESC") d.desc = clean(m[2]);
      else d.req = clean(m[2]);
    }
  }

  // Which search results back each vacancy?
  const backing = (d: Draft) => {
    const idx = supports
      .filter((s) => {
        const t = (s.segment?.text ?? "").trim();
        return t.length > 8 && d.lines.some((line) => line.includes(t) || t.includes(line.slice(0, 50)));
      })
      .flatMap((s) => s.groundingChunkIndices ?? []);
    return [...new Set(idx)].map((i) => chunks[i]?.web).filter((w): w is NonNullable<typeof w> => Boolean(w?.uri));
  };

  const allDomains = chunks.map((c) => (c.web?.domain || c.web?.title || "").replace(/^www\./, "").toLowerCase()).filter(Boolean);
  const urlIn = (d: Draft) => (d.fields.slice(7).join("|").match(/https?:\/\/[^\s|)>\]]+/) ?? [])[0];
  const today = new Date().toISOString().slice(0, 10);
  const isoDate = (v: string | undefined) => {
    const t = v ? Date.parse(v) : NaN;
    return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
  };
  const dropped: Record<string, number> = {};
  const drop = (why: string) => { dropped[why] = (dropped[why] ?? 0) + 1; return false; };
  const seen = new Set<string>();
  const GROUNDING = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;
  const prelim = drafts
    .map((d) => {
      let webs = backing(d);
      const link = urlIn(d);
      // Google's own search-result link in the reply = Gemini really searched; it is resolved (and checked) below.
      if (!webs.length && link && GROUNDING.test(link)) webs = [{ uri: link, title: "", domain: "" }];
      // Not tied to a sentence of the reply, but the apply link is on a site Google Search returned: keep it, backed by that site.
      if (!webs.length) {
        const h = host(link ?? "");
        if (h) webs = chunks.map((c) => c.web).filter((w): w is NonNullable<typeof w> => {
          const dm = (w?.domain || w?.title || "").replace(/^www\./, "").toLowerCase();
          return Boolean(w?.uri && dm && (h === dm || h.endsWith(`.${dm}`)));
        });
      }
      return { d, webs };
    })
    .filter(({ d, webs }) => {
      if (!d.fields[0]) return drop("no title");
      if (!webs.length) return drop("not backed by a search result");
      const closes = isoDate(d.fields[6]);
      if (closes && closes < today) return drop("closing date passed");
      const k = `${d.fields[0]}|${d.fields[1] ?? ""}`.toLowerCase();
      if (seen.has(k)) return drop("duplicate");
      seen.add(k);
      return true;
    })
    .slice(0, 10);

  // Resolve every Google search-result link once (several vacancies often share one advert page).
  const resolved = new Map<string, string>();
  await Promise.all([...new Set(prelim.flatMap(({ webs }) => webs.slice(0, 3).map((w) => w.uri!)))].map(async (u) => resolved.set(u, await resolveRedirect(u))));
  const candidates = prelim.filter(({ webs }) => webs.some((w) => !/vertexaisearch/.test(resolved.get(w.uri!) ?? "")) || drop("search link didn't lead to a page"));

  const jobs = await Promise.all(
    candidates.map(async ({ d, webs }): Promise<GlobalJob> => {
      const [title, employer, location, salary, type, posted, closing, ...rest] = d.fields;
      const sourceUrls = webs.slice(0, 3).map((w) => resolved.get(w.uri!) ?? w.uri!);
      const sourceUrl = sourceUrls.find((u) => !/vertexaisearch/.test(u)) ?? sourceUrls[0];
      const domains = new Set([...webs.map((w) => (w.domain || w.title || "").replace(/^www\./, "").toLowerCase()), ...sourceUrls.map(host)].filter(Boolean));

      // Use Gemini's apply link only if it is on a site Google Search returned for this vacancy and it isn't a dead page.
      const rawLink = (rest.join("|").match(/https?:\/\/[^\s|)>\]]+/) ?? [])[0];
      const proposed = rawLink && GROUNDING.test(rawLink) ? resolved.get(rawLink) : rawLink;
      const h = proposed ? host(proposed) : "";
      const onGroundedSite = Boolean(h) && [...domains].some((dm) => h === dm || h.endsWith(`.${dm}`) || dm.endsWith(`.${h}`));
      // A bare home page ("https://www.teachaway.com") isn't an application link: use the advert page instead.
      const deepLink = (() => { try { const u = new URL(proposed ?? ""); return u.pathname.length > 1 || u.search.length > 1; } catch { return false; } })();
      const apply = proposed && deepLink && onGroundedSite && (await linkWorks(proposed)) ? proposed : sourceUrl;

      return {
        title,
        employer: dash(employer),
        location: dash(location) ?? place,
        salary: dash(salary),
        employmentType: dash(type),
        posted: (() => { const iso = isoDate(posted); return iso && iso > today ? null : dash(posted); })(),
        closing: dash(closing),
        summary: dash(d.desc),
        requirements: dash(d.req),
        url: apply,
        sourceUrl: sourceUrl !== apply ? sourceUrl : null,
        source: (/vertexaisearch/.test(apply) ? "" : host(apply)) || (webs[0].domain || webs[0].title || "web").replace(/^www\./, ""),
      };
    }),
  );

  const diag = {
    query: `${role} | ${place} | page ${p.page}`, model: process.env.GEMINI_SEARCH_MODEL || GEMINI_MODEL, attempts,
    drafts: drafts.length, kept: jobs.length, dropped, chunks: chunks.length, supports: supports.length, domains: allDomains.slice(0, 12),
    candidateKeys: Object.keys(res.candidates?.[0] ?? {}),
    reply: (res.text ?? "").slice(0, 2500),
  };
  console.log("[worldwide-jobs]", JSON.stringify({ ...diag, reply: jobs.length ? undefined : diag.reply.slice(0, 800) }));
  return {
    provider: "web",
    jobs,
    searchWidget: md?.searchEntryPoint?.renderedContent ?? null,
    note: jobs.length ? undefined : "No open vacancies found on the web for this search right now. Try a broader keyword, another city, or no city.",
    diag,
  };
}
