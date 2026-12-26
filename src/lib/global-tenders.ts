import "server-only";
import { createHash } from "node:crypto";
import { query, queryOne } from "./db";
import { gemini, GEMINI_MODEL } from "./gemini";
import { linkWorks, resolveRedirect } from "./global-jobs";

/**
 * Live school purchase requirements from outside the platform — tenders, RFPs, RFQs and bids from schools,
 * school districts, universities and education ministries — found by Gemini with Google Search grounding.
 * Same rules as worldwide jobs: only results Gemini ties to a real search result are kept (nothing invented),
 * links are checked, and results are cached for 6 hours.
 */

export type GlobalTender = {
  title: string;
  buyer: string | null; // school, district, university or ministry
  location: string | null;
  value: string | null; // estimated value / budget as advertised
  quantity: string | null;
  published: string | null;
  deadline: string | null;
  reference: string | null; // tender / bid number
  description: string | null; // what is being bought: scope and specifications
  eligibility: string | null; // who can bid and how
  url: string; // tender notice / bid page
  sourceUrl: string | null;
  source: string;
};
export type TenderSearch = {
  tenders: GlobalTender[];
  searchWidget?: string | null;
  cached?: boolean;
  note?: string;
  diag?: Record<string, unknown>;
};
export type TenderParams = { category: string; country: string; keywords?: string; page?: number };

export const WORLDWIDE = "Worldwide";
export const TENDER_MAX_PAGES = 3;

/** What each vendor category means in procurement language, so the search finds the right notices. */
const CATEGORY_TERMS: Record<string, string> = {
  "School ERP": "school management software / ERP / student information system",
  "Smart Classroom": "smart classroom equipment, interactive flat panels, smart boards, projectors, classroom AV",
  "Lab Equipment": "science laboratory equipment, chemicals and apparatus for schools",
  "STEM & Robotics": "STEM, robotics, coding kits, tinkering / ATL labs for schools",
  Furniture: "school furniture: desks, benches, chairs, classroom and library furniture",
  Uniforms: "school uniforms, sportswear and shoes for students",
  Transport: "school bus / student transportation services and vehicles",
  Library: "library books, e-books and library management for schools",
  Security: "school security: CCTV, access control, guards, fire safety",
  "Learning Platform": "e-learning / LMS / digital content / edtech platforms for schools",
  Cafeteria: "school meals, canteen / cafeteria catering and kitchen equipment",
  Infrastructure: "school construction, renovation, classrooms, toilets, electrical and civil works",
  Other: "goods and services for schools",
};

/** Each "page" searches a different kind of source, so "More results" brings genuinely new notices. */
const PAGE_FOCUS = [
  "Search government e-procurement and tender portals (for example GeM and eProcure in India, Contracts Finder and Find a Tender in the UK, TED in the EU, SAM.gov and state/district bid portals in the US, AusTender, Tenders NZ, MERX/CanadaBuys, UAE and Saudi Etimad portals, and other national portals).",
  "Search school districts', school boards', universities' and education ministries' own procurement, purchasing, RFP and bid pages.",
  "Search tender aggregator and bid notice sites (for example TendersInfo, GlobalTenders, BidNet, DemandStar, Tender Tiger, Tenders On Time) and donor-funded education procurement (World Bank, UNICEF, ADB).",
];

const TTL_HOURS = 6;
let cacheReady: Promise<unknown> | null = null;
const ensureCache = () =>
  (cacheReady ??= query(`CREATE TABLE IF NOT EXISTS ext_job_cache (key TEXT PRIMARY KEY, data JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`).catch((e) => {
    cacheReady = null;
    throw e;
  }));
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim() : "");
const noLinks = (v: string) => v.replace(/\s*\|?\s*https?:\/\/\S+/g, "").replace(/[\s|]+$/, "").trim();
const dash = (v: string | undefined) => (v && !/^(-|–|n\/?a|not (stated|specified|listed|given|disclosed|available)|unknown|none)$/i.test(v) ? v : null);
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const GROUNDING = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;

/** For a direct link Google didn't vouch for: open it and check the notice is really there (its reference number or title). */
async function pageShows(url: string, reference: string | undefined, title: string): Promise<boolean> {
  try {
    const r = await fetch(url, {
      redirect: "follow", signal: AbortSignal.timeout(8_000), cache: "no-store",
      headers: { "user-agent": "Mozilla/5.0 (compatible; EduConnectTenderCheck/1.0)", accept: "text/html" },
    });
    if (!r.ok) return false;
    const text = (await r.text()).slice(0, 600_000).toLowerCase().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const ref = (reference ?? "").trim().toLowerCase();
    if (ref.length >= 4 && ref !== "-" && text.includes(ref)) return true;
    const words = [...new Set(title.toLowerCase().match(/[a-z]{5,}/g) ?? [])];
    return words.length >= 2 && words.filter((w) => text.includes(w)).length >= Math.min(4, Math.ceil(words.length * 0.6));
  } catch {
    return false;
  }
}

export async function searchGlobalTenders(p: TenderParams): Promise<TenderSearch> {
  const params = {
    category: p.category,
    country: p.country.trim(),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    page: Math.min(Math.max(p.page ?? 1, 1), TENDER_MAX_PAGES),
  };
  const key = createHash("sha256").update(JSON.stringify({ kind: "tenders", v: 4, ...params }).toLowerCase()).digest("hex");
  await ensureCache();
  const cached = await queryOne<{ data: TenderSearch }>(
    `SELECT data FROM ext_job_cache WHERE key=$1 AND fetched_at > now() - ($2 || ' hours')::interval`,
    [key, String(TTL_HOURS)],
  );
  if (cached) return { ...cached.data, cached: true };

  const result = await fromWeb(params);
  if (result.tenders.length) {
    await query(
      `INSERT INTO ext_job_cache (key, data, fetched_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, fetched_at=now()`,
      [key, JSON.stringify({ ...result, diag: undefined })],
    );
  }
  return result;
}

type Draft = { fields: string[]; desc: string; elig: string; lines: string[] };

/** "Worldwide" searches these regions side by side, so results aren't all from one country. */
const REGIONS: { where: string; hint: string }[] = [
  { where: "in India", hint: "Look on GeM (gem.gov.in), eprocure.gov.in / CPPP, state e-procurement portals, Samagra Shiksha, Kendriya Vidyalaya and Navodaya Vidyalaya tenders, university tenders, and TendersInfo / Tender Tiger." },
  { where: "in the Middle East and Africa (UAE, Saudi Arabia, Qatar, Oman, Kenya, Nigeria, South Africa, Egypt)", hint: "Look on Etimad, Dubai eSupply, Abu Dhabi and Qatar tender portals, Kenya PPIP, South Africa eTenders, Nigerian ministry tenders, World Bank / UNICEF / AfDB education procurement, and tender aggregators." },
  { where: "in the United Kingdom, Ireland and Europe", hint: "Look on Contracts Finder, Find a Tender, Public Contracts Scotland, Sell2Wales, eTenders Ireland, TED (EU), and universities' and academy trusts' procurement pages." },
  { where: "in the United States, Canada, Australia and New Zealand", hint: "Look on school districts' bids/RFP pages, BidNet, DemandStar, Bonfire, state procurement portals, CanadaBuys/MERX, AusTender, state education departments, and GETS (NZ)." },
];

async function fromWeb(p: Required<TenderParams>): Promise<TenderSearch> {
  if (p.country !== WORLDWIDE) return fromRegion(p, `in ${p.country}`, 10);
  const parts = await Promise.allSettled(REGIONS.map((r) => fromRegion(p, r.where, 5, r.hint)));
  const ok = parts.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!ok.length) throw (parts[0] as PromiseRejectedResult).reason;
  const seen = new Set<string>();
  const tenders = ok.flatMap((r) => r.tenders).filter((t) => {
    const k = `${t.title}|${t.buyer ?? ""}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return {
    tenders,
    searchWidget: ok.find((r) => r.searchWidget)?.searchWidget ?? null,
    note: tenders.length ? undefined : ok[0].note,
    diag: { regions: ok.map((r) => r.diag), failed: parts.filter((r) => r.status === "rejected").length },
  };
}

async function fromRegion(p: Required<TenderParams>, where: string, max: number, hint?: string): Promise<TenderSearch> {
  const worldwide = p.country === WORLDWIDE;
  const what = [p.keywords, CATEGORY_TERMS[p.category] ?? p.category].filter(Boolean).join(" — ");
  const prompt = `Search Google for open tenders, RFPs, RFQs or bids from schools, school districts, universities, colleges or education departments ${where} for: ${what}.
Run several searches, for example "${p.keywords || p.category} tender school", "${p.keywords || p.category} RFP school district", "${p.keywords || p.category} bid university", "supply of ${p.keywords || p.category} for schools tender".
Today's date: ${new Date().toISOString().slice(0, 10)}. Prefer notices published in the last 60 days whose bid deadline is after today.
${hint ?? PAGE_FOCUS[p.page - 1]}${hint && p.page > 1 ? `\n${PAGE_FOCUS[p.page - 1]}` : ""}
Rules:
- Only report notices from web pages your searches actually returned. Never invent a notice, value, quantity, date or link; if a detail isn't on the page, write -.
- Skip notices whose deadline has already passed.
- The link must be the address of that one notice as shown in your search results (not a search-results or listing page).
List up to ${max} notices (find at least 3 if they exist; keep searching other portals before stopping). For each notice output exactly these three lines and nothing else:
TENDER: <title of what is being bought> | <buyer's actual name, e.g. Springfield Public Schools or Delhi Directorate of Education> | <city, country> | <estimated value or budget with currency, or -> | <quantity, or -> | <published date, or -> | <bid deadline, or -> | <tender / reference number, or -> | <link>
DESC: <2-3 sentences: exactly what is required — items, specifications, scope of work, delivery or contract period>
ELIG: <who can bid and how: eligibility, EMD / bid security, documents, submission method, or ->
Only if your searches found nothing at all, output exactly: NONE`;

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
    res = await ask(`You MUST run Google Search now (several searches if needed) and only report notices from the pages it returns. Do not answer from memory.\n\n${prompt}`);
  }

  const md = res.candidates?.[0]?.groundingMetadata;
  const chunks = md?.groundingChunks ?? [];
  const supports = md?.groundingSupports ?? [];

  const drafts: Draft[] = [];
  for (const raw of (res.text ?? "").split("\n")) {
    const l = raw.trim().replace(/^[-*\d.)\s]+(?=\**(TENDER|DESC|ELIG):)/i, "");
    const m = l.match(/^\**(TENDER|DESC|ELIG):\**\s*(.*)$/i);
    if (!m) continue;
    const kind = m[1].toUpperCase();
    if (kind === "TENDER") drafts.push({ fields: m[2].split("|").map(clean), desc: "", elig: "", lines: [l] });
    else if (drafts.length) {
      const d = drafts[drafts.length - 1];
      d.lines.push(l);
      if (kind === "DESC") d.desc = noLinks(clean(m[2]));
      else d.elig = noLinks(clean(m[2]));
    }
  }

  const backing = (d: Draft) => {
    const idx = supports
      .filter((s) => {
        const t = (s.segment?.text ?? "").trim();
        return t.length > 8 && d.lines.some((line) => line.includes(t) || t.includes(line.slice(0, 50)));
      })
      .flatMap((s) => s.groundingChunkIndices ?? []);
    return [...new Set(idx)].map((i) => chunks[i]?.web).filter((w): w is NonNullable<typeof w> => Boolean(w?.uri));
  };
  const urlIn = (d: Draft) => (d.fields.slice(8).join("|").match(/https?:\/\/[^\s|)>\]]+/) ?? [])[0];
  const today = new Date().toISOString().slice(0, 10);
  const isoDate = (v: string | undefined) => {
    const t = v ? Date.parse(v.replace(/(\d)(st|nd|rd|th)\b/g, "$1")) : NaN;
    return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
  };
  const dropped: Record<string, number> = {};
  const drop = (why: string) => { dropped[why] = (dropped[why] ?? 0) + 1; return false; };
  const seen = new Set<string>();

  const drafted = drafts
    .map((d) => {
      let webs = backing(d);
      const link = urlIn(d);
      if (!webs.length && link && GROUNDING.test(link)) webs = [{ uri: link, title: "", domain: "" }];
      if (!webs.length) {
        const h = host(link ?? "");
        if (h) webs = chunks.map((c) => c.web).filter((w): w is NonNullable<typeof w> => {
          const dm = (w?.domain || w?.title || "").replace(/^www\./, "").toLowerCase();
          return Boolean(w?.uri && dm && (h === dm || h.endsWith(`.${dm}`)));
        });
      }
      return { d, webs };
    });
  // Direct links with no search backing: keep only if the page really shows that notice.
  const checked = await Promise.all(drafted.map(async ({ d, webs }) => {
    const link = urlIn(d);
    if (webs.length || !link || GROUNDING.test(link) || !d.fields[0]) return { d, webs };
    return (await pageShows(link, d.fields[7], d.fields[0])) ? { d, webs: [{ uri: link, title: host(link), domain: host(link) }] } : { d, webs };
  }));
  const prelim = checked
    .filter(({ d, webs }) => {
      if (!d.fields[0]) return drop("no title");
      if (!webs.length) return drop("not backed by a search result");
      const closes = isoDate(d.fields[6]);
      if (closes && closes < today) return drop("deadline passed");
      const pub = isoDate(d.fields[5]);
      if (!closes && (!pub || pub < new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10))) return drop("no deadline and not recent");
      const k = `${d.fields[0]}|${d.fields[1] ?? ""}`.toLowerCase();
      if (seen.has(k)) return drop("duplicate");
      seen.add(k);
      return true;
    })
    .slice(0, max);

  const resolved = new Map<string, string>();
  await Promise.all([...new Set(prelim.flatMap(({ d, webs }) => [...webs.slice(0, 3).map((w) => w.uri!), ...(GROUNDING.test(urlIn(d) ?? "") ? [urlIn(d)!] : [])]))].map(async (u) => resolved.set(u, await resolveRedirect(u))));
  const candidates = prelim.filter(({ webs }) => webs.some((w) => !/vertexaisearch/.test(resolved.get(w.uri!) ?? "")) || drop("search link didn't lead to a page"));

  const tenders = await Promise.all(
    candidates.map(async ({ d, webs }): Promise<GlobalTender> => {
      const [title, buyer, location, value, quantity, published, closing, reference] = d.fields;
      const sourceUrls = webs.slice(0, 3).map((w) => resolved.get(w.uri!) ?? w.uri!);
      const sourceUrl = sourceUrls.find((u) => !/vertexaisearch/.test(u)) ?? sourceUrls[0];
      const domains = new Set([...webs.map((w) => (w.domain || w.title || "").replace(/^www\./, "").toLowerCase()), ...sourceUrls.map(host)].filter(Boolean));
      const rawLink = urlIn(d);
      const proposed = rawLink && GROUNDING.test(rawLink) ? resolved.get(rawLink) : rawLink;
      const h = proposed ? host(proposed) : "";
      const onGroundedSite = Boolean(h) && [...domains].some((dm) => h === dm || h.endsWith(`.${dm}`) || dm.endsWith(`.${h}`));
      const deepLink = (() => { try { const u = new URL(proposed ?? ""); return u.pathname.length > 1 || u.search.length > 1; } catch { return false; } })();
      const url = proposed && !/vertexaisearch/.test(proposed) && deepLink && onGroundedSite && (await linkWorks(proposed)) ? proposed : sourceUrl;
      return {
        title,
        buyer: /^(school|university|college|ministry|district|school district|department)$/i.test(buyer ?? "") ? null : dash(buyer?.replace(/_\d+$/, "")),
        location: dash(location) ?? (worldwide ? null : p.country),
        value: dash(value),
        quantity: dash(quantity),
        published: (() => { const iso = isoDate(published); return iso && iso > today ? null : dash(published); })(),
        deadline: dash(closing),
        reference: dash(reference),
        description: dash(d.desc),
        eligibility: dash(d.elig),
        url,
        sourceUrl: sourceUrl !== url ? sourceUrl : null,
        source: (/vertexaisearch/.test(url) ? "" : host(url)) || (webs[0].domain || webs[0].title || "web").replace(/^www\./, ""),
      };
    }),
  );

  const diag = {
    query: `${what} | ${where} | page ${p.page}`, model: process.env.GEMINI_SEARCH_MODEL || GEMINI_MODEL, attempts,
    drafts: drafts.length, kept: tenders.length, dropped, chunks: chunks.length, supports: supports.length,
    reply: (res.text ?? "").slice(0, 2500),
  };
  console.log("[worldwide-tenders]", JSON.stringify({ ...diag, reply: tenders.length ? undefined : diag.reply.slice(0, 800) }));
  return {
    tenders,
    searchWidget: md?.searchEntryPoint?.renderedContent ?? null,
    note: tenders.length ? undefined : "No open school tenders found on the web for this search right now. Try another category, a broader keyword or Worldwide.",
    diag,
  };
}
