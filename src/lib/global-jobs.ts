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
  listing?: boolean; // the best link found is a job-site search page that lists this vacancy, not the advert itself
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
export type GlobalParams = { category: JobCategory; country: string; state?: string; city?: string; keywords?: string; lane?: number };

export const GLOBAL_COUNTRIES = [
  "United States", "United Kingdom", "Canada", "Australia", "New Zealand", "Ireland", "India", "United Arab Emirates",
  "Saudi Arabia", "Qatar", "Oman", "Kuwait", "Bahrain", "Singapore", "Malaysia", "Hong Kong", "Japan", "South Korea",
  "China", "Thailand", "Vietnam", "Indonesia", "Germany", "France", "Netherlands", "Belgium", "Switzerland", "Austria",
  "Italy", "Spain", "Poland", "South Africa", "Kenya", "Nigeria", "Egypt", "Brazil", "Mexico",
];

/** Each search fans out into LANES_PER_PAGE parallel "lanes", each covering a different kind of source; "More results" runs the next set. */
export const LANES_PER_PAGE = 5;
export const MAX_PAGES = 3;
export const MAX_LANE = LANES_PER_PAGE * MAX_PAGES;

const ROLE_LABEL: Record<JobCategory, string> = {
  principal: "principal / head of school", "vice-principal": "vice principal / deputy head", teacher: "teacher", administrative: "school administrative / office staff",
};
/** Other titles the same job is advertised under, so lanes on later pages catch differently-worded adverts. */
const ROLE_SYNONYMS: Record<JobCategory, string> = {
  principal: "principal, head of school, headteacher, headmaster, headmistress, school director, school leader, head of campus",
  "vice-principal": "vice principal, deputy head, assistant principal, deputy principal, head of section, academic coordinator, head of primary / secondary",
  teacher: "teacher, educator, PGT, TGT, PRT, faculty, subject teacher, homeroom teacher, lecturer (school)",
  administrative: "school administrator, office manager, admissions officer, registrar, accountant, school business manager, front office, HR executive at a school",
};

/** The job sites that matter in each country (the rest of the world falls back to international boards). */
const COUNTRY_BOARDS: Record<string, { boards: string; public: string }> = {
  India: { boards: "Naukri, Indeed India, LinkedIn, foundit (Monster), Shine, TimesJobs, Apna, WorkIndia, Teachers.Ind / TeacherJob portals", public: "KVS, NVS, state teacher recruitment boards (TET/TRB), DSSSB, army public schools, and state education department notices" },
  "United States": { boards: "Indeed, LinkedIn, SchoolSpring, K12JobSpot, EDJOIN, Frontline / AppliTrack, Glassdoor, ZipRecruiter, HigherEdJobs", public: "school districts' HR / careers pages, state education job boards (e.g. REAP, TEAM, PA-Educator)" },
  "United Kingdom": { boards: "Teaching Vacancies (DfE), TES, Eteach, Guardian Jobs, Indeed UK, LinkedIn, Reed, myjobscotland", public: "local authority and academy trust vacancies pages" },
  Ireland: { boards: "EducationPosts.ie, Indeed Ireland, LinkedIn, IrishJobs, publicjobs.ie", public: "Education and Training Boards (ETB) vacancies pages" },
  Canada: { boards: "Indeed Canada, LinkedIn, Applytoeducation, Job Bank, Eluta, Workopolis", public: "school boards' and divisions' careers pages" },
  Australia: { boards: "Seek, Indeed Australia, LinkedIn, Jora, Teach.NSW / Teach Queensland, Education Jobs Victoria (Recruitment Online)", public: "state education departments and Catholic education offices" },
  "New Zealand": { boards: "Education Gazette, Seek NZ, Trade Me Jobs, Indeed NZ, LinkedIn", public: "schools' own vacancies pages" },
  "United Arab Emirates": { boards: "Bayt, GulfTalent, Naukrigulf, Indeed UAE, LinkedIn, TES, Dubizzle Jobs", public: "GEMS, Aldar Education, Taaleem, Bloom, Nord Anglia and ADEK / KHDA school careers pages" },
  "Saudi Arabia": { boards: "Bayt, GulfTalent, Naukrigulf, Indeed Saudi, LinkedIn, TES", public: "international school groups' careers pages" },
  Qatar: { boards: "Bayt, GulfTalent, Naukrigulf, Indeed Qatar, LinkedIn, TES", public: "Qatar Foundation and school groups' careers pages" },
  Oman: { boards: "Bayt, GulfTalent, Naukrigulf, LinkedIn, TES", public: "schools' own careers pages" },
  Kuwait: { boards: "Bayt, GulfTalent, Naukrigulf, LinkedIn, TES", public: "schools' own careers pages" },
  Bahrain: { boards: "Bayt, GulfTalent, Naukrigulf, LinkedIn, TES", public: "schools' own careers pages" },
  Singapore: { boards: "MyCareersFuture, JobStreet, LinkedIn, Indeed Singapore, TES", public: "MOE and international schools' careers pages" },
  Malaysia: { boards: "JobStreet, Hiredly, LinkedIn, Indeed Malaysia, TES", public: "international and private school groups' careers pages" },
  "Hong Kong": { boards: "JobsDB, CTgoodjobs, LinkedIn, TES, Indeed HK", public: "schools' own vacancies pages" },
  China: { boards: "TES, TeachAway, LinkedIn, Dave's ESL Cafe, eChinacities, Zhaopin", public: "international and bilingual school groups' careers pages" },
  "South Africa": { boards: "PNet, Careers24, Indeed South Africa, LinkedIn, EduPosts, Jobmail", public: "provincial education department vacancy circulars and independent schools' pages" },
  Kenya: { boards: "BrighterMonday, MyJobMag Kenya, Fuzu, LinkedIn, Indeed Kenya", public: "TSC adverts and schools' own pages" },
  Nigeria: { boards: "Jobberman, MyJobMag, Hot Nigerian Jobs, LinkedIn, Indeed Nigeria", public: "state SUBEB / teaching service commission adverts and private schools' pages" },
};
const INTL_BOARDS = "LinkedIn, Indeed, TES, TeachAway, Search Associates, Schrole, ISS (International Schools Services), Glassdoor";

type Lane = { focus: string; titles: "main" | "synonyms" };
function laneFor(country: string, lane: number): Lane {
  const c = COUNTRY_BOARDS[country];
  const lanes: Lane[] = [
    // Page 1: the biggest sources
    { focus: `Search the major job boards: ${c?.boards ?? INTL_BOARDS}.`, titles: "main" },
    { focus: "Search LinkedIn Jobs and Indeed specifically (site:linkedin.com/jobs, site:indeed.com and the country's Indeed site).", titles: "main" },
    { focus: "Search schools' own careers / vacancies pages and school groups' career sites (search for 'careers', 'vacancies', 'we are hiring', 'join our team' on school websites).", titles: "main" },
    { focus: `Search government, public and district school recruitment: ${c?.public ?? "national and regional education departments and public school systems"}.`, titles: "main" },
    { focus: `Search education and international-school recruiters: ${c ? `${c.boards.split(",").slice(0, 3).join(",")}, ` : ""}TES, TeachAway, Search Associates, Schrole, ISS, Teachanywhere, Satis Education, Protocol Education and local education recruitment agencies.`, titles: "main" },
    // Page 2: same sources, other titles
    { focus: `Search the major job boards: ${c?.boards ?? INTL_BOARDS}.`, titles: "synonyms" },
    { focus: "Search LinkedIn Jobs, Indeed and Glassdoor.", titles: "synonyms" },
    { focus: "Search schools' own careers pages and school groups' career sites.", titles: "synonyms" },
    { focus: "Search for adverts posted in the last 7 days on any job site, school website or newspaper jobs section.", titles: "main" },
    { focus: "Search newspaper and classified job sections, Facebook / social media school hiring posts that link to an application page, and education association job boards.", titles: "main" },
    // Page 3: deeper / wider
    { focus: "Search second-tier and regional job sites and aggregators (for example Jooble, Adzuna, Careerjet, Talent.com, SimplyHired, Jobrapido) for adverts that link to the school's application page.", titles: "main" },
    { focus: "Search CBSE / ICSE / IB / Cambridge / American-curriculum / British-curriculum school vacancies (whichever curricula are used in this place).", titles: "synonyms" },
    { focus: "Search private, international, boarding and chain schools' recruitment pages and their applicant tracking systems (Workday, Teamtailor, Greenhouse, Lever, iCIMS, SmartRecruiters, TalentEd, Frontline).", titles: "synonyms" },
    { focus: "Search for adverts posted in the last 30 days that the biggest job boards may not carry, including nearby towns.", titles: "synonyms" },
    { focus: `Search the major job boards again with different search terms: ${c?.boards ?? INTL_BOARDS}.`, titles: "synonyms" },
  ];
  return lanes[(lane - 1) % lanes.length];
}

/** The search model: a stronger model finds more results; falls back to the default model if it isn't available. */
const SEARCH_MODEL = process.env.GEMINI_SEARCH_MODEL || "gemini-3.5-flash";
let searchModelOk = true;

/**
 * Gemini + Google Search with a time budget (shared by worldwide jobs and tenders).
 * Uses the stronger model for up to 55s, then hands over to the fast model rather than failing;
 * if the stronger model isn't available on this account, it switches to the fast model for good.
 */
export function groundedSearcher(deadline: number, tag: string) {
  let model = searchModelOk ? SEARCH_MODEL : GEMINI_MODEL;
  const call = (text: string, m: string, ms: number) =>
    gemini().models.generateContent({
      model: m,
      contents: text,
      config: { tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: AbortSignal.timeout(Math.max(5_000, Math.min(ms, deadline - Date.now()))) },
    });
  const isTimeout = (e: unknown) => ["TimeoutError", "AbortError"].includes((e as Error).name) || /aborted|timeout/i.test((e as Error).message ?? "");
  const ask = async (text: string) => {
    if (model === GEMINI_MODEL) return call(text, model, 95_000);
    try {
      return await call(text, model, 55_000);
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 404 || st === 400 || /not found|not supported|unknown model/i.test((e as Error).message ?? "")) {
        console.warn(`[${tag}] search model unavailable, falling back:`, model, (e as Error).message?.slice(0, 200));
        searchModelOk = false;
        model = GEMINI_MODEL;
        return call(text, model, 95_000);
      }
      if (isTimeout(e) && deadline - Date.now() > 15_000) {
        console.warn(`[${tag}] search model timed out, using the fast model for this lane`);
        model = GEMINI_MODEL;
        return call(text, model, 95_000);
      }
      throw e;
    }
  };
  return { ask, model: () => model };
}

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
    state: (p.state ?? "").trim().slice(0, 60),
    city: (p.city ?? "").trim().slice(0, 60),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    lane: Math.min(Math.max(p.lane ?? 1, 1), MAX_LANE),
  };
  const key = createHash("sha256").update(JSON.stringify({ v: 12, ...params }).toLowerCase()).digest("hex");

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

/** Parses advert dates, reading 02-01-2027 as 2 January outside the US. Returns YYYY-MM-DD or null. */
export function parseAdvertDate(v: string | undefined | null, country = ""): string | null {
  if (!v) return null;
  const m = v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) {
    const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const monthFirst = country === "United States" ? a <= 12 : a <= 12 && b > 12;
    const [d, mo] = monthFirst ? [b, a] : [a, b];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const t = Date.parse(v.replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,\s*\d{1,2}(:\d{2})?\s*(am|pm)\b/i, ""));
  if (Number.isNaN(t)) return null;
  const d = new Date(t); // parsed in the server's local time zone, so read it back the same way
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const GENERIC = new Set(("principal principals head heads school schools teacher teachers teaching vice deputy jobs job vacancy vacancies career careers hiring recruitment " +
  "public private international global academy education educational institution institutions group groups trust society college university services management " +
  "india indian tamil nadu state city senior secondary higher matric matriculation primary english cbse icse cambridge with from for and the new").split(" "));
const words = (s: string | null | undefined) => (s ?? "").toLowerCase().normalize("NFKD").match(/[a-z]{4,}/g) ?? [];

/** A site's bare home page is never an advert. */
export function isHomePage(url: string): boolean {
  try { const u = new URL(url); return u.pathname.replace(/\/+$/, "") === "" && !u.search; } catch { return true; }
}

/**
 * Rejects a real page that belongs to a different job: when the address spells out an employer or place in words
 * (e.g. naukri "…headmaster-velammal-nexus-chennai…"), it must mention this result's employer, or for a list page its place.
 */
export function linkFits(url: string, owner?: string | null, place?: string | null): boolean {
  let slug: string[];
  try { slug = words(decodeURIComponent(new URL(url).pathname)).filter((w) => !GENERIC.has(w)); } catch { return false; }
  if (slug.length < 2) return true; // address carries no names (ID-style links): nothing to compare
  const ownerWords = words(owner).filter((w) => !GENERIC.has(w));
  const placeWords = words(place).filter((w) => !GENERIC.has(w));
  const hit = (ws: string[]) => ws.some((w) => slug.some((x) => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))));
  if (isListingPage(url)) return !placeWords.length || hit(placeWords);
  // The page is on the employer's own site, or its address names the employer (or at least the place when the employer is anonymous).
  const host = (() => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } })();
  if (ownerWords.some((w) => host.includes(w.slice(0, 5)))) return true;
  return ownerWords.length ? hit(ownerWords) : !placeWords.length || hit(placeWords);
}

/**
 * Picks links for one result under a strict rule: only addresses Google Search itself returned for it,
 * or addresses we opened and saw the result on. Anything the model typed that can't be confirmed is never used.
 * Returns null when no real link is left (the result is then dropped).
 */
export async function chooseRealLinks(o: {
  lineResults: string[]; // Google's own result links written in this result's line (already resolved)
  supportResults: string[]; // pages Google tied to this result's text (already resolved)
  siteResults: string[]; // other Google results on the same site as the model's link (need confirming)
  typed: string | undefined; // the link the model typed itself (needs confirming)
  title: string;
  reference?: string;
  owner?: string | null; // employer / buyer
  place?: string | null; // city, state, country
}): Promise<{ url: string; alt: string | null; listing: boolean } | null> {
  const fits = (u: string) => linkFits(u, o.owner, o.place);
  const real = (u: string | undefined): u is string => Boolean(u && /^https?:\/\//.test(u) && !/vertexaisearch\.cloud\.google\.com/.test(u) && !isHomePage(u) && fits(u));
  const confirmed = async (u: string) => !looksInvented(u) && (await pageShows(u, o.reference, o.title));
  const google = [...new Set([...o.lineResults, ...o.supportResults].filter(real))];
  const picks: string[] = [];
  // 1. Google's result pages for this exact result (single adverts before job-board lists).
  for (const u of google.filter((u) => !isListingPage(u))) if (await linkWorks(u)) picks.push(u);
  // 2. The model's own link, only when the page really shows this result.
  if (real(o.typed) && !picks.includes(o.typed) && !google.includes(o.typed) && (await confirmed(o.typed))) picks.unshift(o.typed);
  // 3. Other Google results on the same site, only when the page shows this result.
  if (!picks.length) for (const u of o.siteResults.filter(real)) if (!picks.includes(u) && (await confirmed(u))) { picks.push(u); break; }
  if (picks.length) return { url: picks[0], alt: picks.find((u) => u !== picks[0]) ?? null, listing: false };
  // 4. Last resort: a job-board / tender-site list page Google returned for this result (labelled as a list, not an advert).
  const list = google.find((u) => isListingPage(u));
  return list ? { url: list, alt: null, listing: true } : null;
}

/** Job-board links whose ID doesn't have the board's real format were made up by the model. */
export function looksInvented(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    if (/(^|\.)indeed\./.test(h) && u.searchParams.has("jk")) return !/^[0-9a-f]{16}$/i.test(u.searchParams.get("jk") ?? "");
    if (/(^|\.)naukri\.com$/.test(h) && /job-listings-/.test(u.pathname)) return /0{6}\/?$/.test(u.pathname) || !/-\d{12}\/?$/.test(u.pathname);
    if (/(^|\.)simplyhired\./.test(h) && /^\/job\//.test(u.pathname)) return /^\/job\/[a-z]+(-[a-z]+){2,}\/?$/i.test(u.pathname);
    if (/(^|\.)glassdoor\./.test(h) && /job-listing/.test(u.pathname)) return !/jl=\d{6,}|JV_KO|_IL\./i.test(url);
    if (/(^|\.)linkedin\.com$/.test(h) && /\/jobs\/view\//.test(u.pathname)) return !/\/jobs\/view\/(?:[^/]*-)?\d{8,}\/?$/.test(u.pathname);
    return false;
  } catch {
    return true;
  }
}

/** Job-site search / listing pages (many jobs on one page) rather than one advert. */
export function isListingPage(url: string): boolean {
  try {
    const u = new URL(url);
    // Only job boards have search pages; a school's own careers page listing its openings is fine.
    if (!/(^|\.)(indeed|linkedin|naukri|naukrigulf|glassdoor|foundit|monster|shine|timesjobs|jooble|seek|simplyhired|ziprecruiter|bayt|gulftalent|jobstreet|careerjet|talent|adzuna|bebee|apna|workindia|reed|totaljobs|jobrapido|jobsdb|careers24|pnet|jobberman|tendertiger|bidassist|tendersinfo|tender247|tenderdetail|globaltenders|tendersontime|bidnetdirect|demandstar|rfpmart|tendersniper|tenderimpulse)\./i.test(u.hostname)) return false;
    const path = u.pathname.toLowerCase();
    if (/(^|\/)(q-|m\/jobs|jobs\/search|search|find-jobs|job-search|tenderailist|tender-search|tenders-search)/.test(path) || /-jobs-in-|jobs-in-[a-z]|\/[a-z-]+-jobs(\.html)?\/?$/.test(path)) return true;
    return ["q", "keywords", "search", "query", "searchtext", "keyword"].some((k) => u.searchParams.has(k));
  } catch {
    return false;
  }
}

/** For a direct link Google didn't vouch for: open it and check the advert is really there (a reference number, or most of the title's words). */
export async function pageShows(url: string, reference: string | undefined, title: string): Promise<boolean> {
  try {
    const r = await fetch(url, {
      redirect: "follow", signal: AbortSignal.timeout(8_000), cache: "no-store",
      headers: { "user-agent": "Mozilla/5.0 (compatible; EduConnectLinkCheck/1.0)", accept: "text/html" },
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
  const place = [p.city, p.state, p.country].filter(Boolean).join(", ");
  const L = laneFor(p.country, p.lane);
  const titles = L.titles === "synonyms" ? ROLE_SYNONYMS[p.category] : ROLE_LABEL[p.category];
  const role = [p.keywords, titles].filter(Boolean).join(" — ");
  const near = p.city ? `in or near ${place}` : p.state ? `anywhere in ${place}` : `anywhere in ${p.country}`;
  const prompt = `Use Google Search to find as many currently open school job vacancies as you can for: ${role}, ${near}.
Today's date: ${new Date().toISOString().slice(0, 10)}.
${L.focus}
Run several different searches (vary the job title, the place name${p.city ? " and nearby areas" : p.state ? " and the main cities in it" : " and the main cities"}, and the site) and keep going until you have at least 10 vacancies or have truly run out.
Rules:
- Only include vacancies that are currently open (closing date not passed) and advertised on a real web page you found in the search results.
- Each vacancy must be a single advert at a school / school group / education employer, not a search-results page or a list of many jobs.
- Never invent a vacancy, salary, date or link. If a detail isn't on the page, write -.
- The apply link must be the exact address of that vacancy's advert or application page as shown in your search results.
List up to 15 vacancies. For each vacancy output exactly these three lines and nothing else:
JOB: <job title> | <school or employer> | <city, state, country> | <salary as advertised, with currency, or -> | <full-time / part-time / contract, or -> | <date posted, or -> | <closing date, or -> | <apply link>
DESC: <2-3 sentence description of the role and the school, from the advert>
REQ: <key requirements: qualifications, experience, curriculum, or ->
If you find no open vacancies, output exactly: NONE`;

  // Gemini decides for itself whether to search. A reply with no search sources is from memory, so ask again (firmly) once.
  const deadline = Date.now() + 110_000;
  const searcher = groundedSearcher(deadline, "worldwide-jobs");
  const ask = searcher.ask;
  let res = await ask(prompt);
  let attempts = 1;
  const searched = (r: typeof res) => Boolean(r.candidates?.[0]?.groundingMetadata?.groundingChunks?.length) || /vertexaisearch\.cloud\.google\.com\/grounding-api-redirect/.test(r.text ?? "");
  if (!searched(res) && deadline - Date.now() > 12_000) {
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
  const isoDate = (v: string | undefined) => parseAdvertDate(v, p.country);
  const dropped: Record<string, number> = {};
  const drop = (why: string) => { dropped[why] = (dropped[why] ?? 0) + 1; return false; };
  const seen = new Set<string>();
  const GROUNDING = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;
  type Web = { uri?: string; title?: string; domain?: string };
  const prelim = drafts
    .filter((d) => {
      if (!d.fields[0]) return drop("no title");
      const closes = isoDate(d.fields[6]);
      if (closes && closes < today) return drop("closing date passed");
      const k = `${d.fields[0]}|${d.fields[1] ?? ""}`.toLowerCase();
      if (seen.has(k)) return drop("duplicate");
      seen.add(k);
      return true;
    })
    .slice(0, 15)
    .map((d) => {
      const typed = urlIn(d);
      const lineGrounding = (d.lines.join(" ").match(/https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[^\s|)>\]]+/g) ?? []);
      const supported = backing(d).map((w: Web) => w.uri!).filter(Boolean);
      const h = typed && !GROUNDING.test(typed) ? host(typed) : "";
      const sameSite = h
        ? chunks.map((c) => c.web).filter((w): w is NonNullable<typeof w> => {
            const dm = (w?.domain || w?.title || "").replace(/^www\./, "").toLowerCase();
            return Boolean(w?.uri && dm && (h === dm || h.endsWith(`.${dm}`)));
          }).map((w) => w.uri!)
        : [];
      return { d, typed: typed && !GROUNDING.test(typed) ? typed : undefined, lineGrounding, supported, sameSite };
    });

  // Resolve every Google result link once (several vacancies often share one advert page).
  const resolved = new Map<string, string>();
  await Promise.all(
    [...new Set(prelim.flatMap((x) => [...x.lineGrounding, ...x.supported.slice(0, 3), ...x.sameSite.slice(0, 3)]))].map(async (u) => resolved.set(u, await resolveRedirect(u))),
  );
  const r = (u: string) => resolved.get(u) ?? u;

  const picked = await Promise.all(
    prelim.map(async (x) => {
      const [title, employer] = x.d.fields;
      const links = await chooseRealLinks({
        lineResults: x.lineGrounding.map(r),
        supportResults: x.supported.slice(0, 3).map(r),
        siteResults: x.sameSite.slice(0, 3).map(r),
        typed: x.typed,
        title: `${title} ${employer ?? ""}`,
        owner: employer,
        place: x.d.fields[2],
      });
      if (!links) drop("no real link found");
      return { ...x, links };
    }),
  );

  const jobs: GlobalJob[] = picked
    .filter((x): x is typeof x & { links: NonNullable<typeof x.links> } => Boolean(x.links))
    .map(({ d, links }) => {
      const [title, employer, location, salary, type, posted, closing] = d.fields;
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
        url: links.url,
        listing: links.listing || undefined,
        sourceUrl: links.alt,
        source: host(links.url),
      };
    });

  const diag = {
    query: `${role} | ${place} | lane ${p.lane}`, model: searcher.model(), attempts,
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
