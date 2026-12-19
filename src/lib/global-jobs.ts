import "server-only";
import { createHash } from "node:crypto";
import { query, queryOne } from "./db";
import { gemini, GEMINI_MODEL } from "./gemini";

/**
 * Live vacancies from outside the platform.
 *  - Adzuna job-search API (structured listings) for the countries it covers, when ADZUNA_APP_ID/KEY are set.
 *  - Otherwise Gemini with Google Search grounding. Only vacancies that Gemini ties to a real
 *    search result (grounding chunk) are kept, so nothing is invented.
 * Results are cached for 6 hours to keep API usage low.
 */

export type JobCategory = "principal" | "vice-principal" | "teacher" | "administrative";
export type GlobalJob = {
  title: string;
  employer: string | null;
  location: string | null;
  salary: string | null;
  posted: string | null;
  summary: string | null;
  url: string;
  source: string;
};
export type GlobalSearch = {
  provider: "adzuna" | "web";
  jobs: GlobalJob[];
  searchWidget?: string | null; // Google Search suggestions (must be shown with grounded results)
  cached?: boolean;
  note?: string;
};
export type GlobalParams = { category: JobCategory; country: string; city?: string; keywords?: string; page?: number };

export const GLOBAL_COUNTRIES = [
  "United States", "United Kingdom", "Canada", "Australia", "New Zealand", "Ireland", "India", "United Arab Emirates",
  "Saudi Arabia", "Qatar", "Oman", "Kuwait", "Bahrain", "Singapore", "Malaysia", "Hong Kong", "Japan", "South Korea",
  "China", "Thailand", "Vietnam", "Indonesia", "Germany", "France", "Netherlands", "Belgium", "Switzerland", "Austria",
  "Italy", "Spain", "Poland", "South Africa", "Kenya", "Nigeria", "Egypt", "Brazil", "Mexico",
];

const ADZUNA: Record<string, { cc: string; currency: string; lang?: "fr" | "de" | "nl" | "it" | "es" | "pl" | "pt" }> = {
  "United States": { cc: "us", currency: "$" }, "United Kingdom": { cc: "gb", currency: "£" }, Canada: { cc: "ca", currency: "C$" },
  Australia: { cc: "au", currency: "A$" }, "New Zealand": { cc: "nz", currency: "NZ$" }, India: { cc: "in", currency: "₹" },
  Singapore: { cc: "sg", currency: "S$" }, "South Africa": { cc: "za", currency: "R" }, Germany: { cc: "de", currency: "€", lang: "de" },
  France: { cc: "fr", currency: "€", lang: "fr" }, Netherlands: { cc: "nl", currency: "€", lang: "nl" }, Belgium: { cc: "be", currency: "€", lang: "fr" },
  Switzerland: { cc: "ch", currency: "CHF ", lang: "de" }, Austria: { cc: "at", currency: "€", lang: "de" }, Italy: { cc: "it", currency: "€", lang: "it" },
  Spain: { cc: "es", currency: "€", lang: "es" }, Poland: { cc: "pl", currency: "zł ", lang: "pl" }, Brazil: { cc: "br", currency: "R$", lang: "pt" },
  Mexico: { cc: "mx", currency: "MX$", lang: "es" },
};

// What schools call each role, in the local language where it matters.
const TERMS: Record<string, Record<JobCategory, string>> = {
  en: { principal: "school principal", "vice-principal": "vice principal", teacher: "teacher", administrative: "school administrator" },
  gb: { principal: "headteacher", "vice-principal": "deputy headteacher", teacher: "teacher", administrative: "school business manager" },
  fr: { principal: "directeur d'école", "vice-principal": "proviseur adjoint", teacher: "enseignant", administrative: "secrétaire scolaire" },
  de: { principal: "Schulleiter", "vice-principal": "stellvertretender Schulleiter", teacher: "Lehrer", administrative: "Schulverwaltung" },
  nl: { principal: "schoolleider", "vice-principal": "adjunct-directeur", teacher: "docent", administrative: "schooladministratie" },
  it: { principal: "dirigente scolastico", "vice-principal": "vicepreside", teacher: "insegnante", administrative: "segreteria scolastica" },
  es: { principal: "director de colegio", "vice-principal": "subdirector colegio", teacher: "profesor", administrative: "administrativo colegio" },
  pl: { principal: "dyrektor szkoły", "vice-principal": "wicedyrektor szkoły", teacher: "nauczyciel", administrative: "sekretarz szkoły" },
  pt: { principal: "diretor escolar", "vice-principal": "vice-diretor escolar", teacher: "professor", administrative: "secretário escolar" },
};

const ROLE_LABEL: Record<JobCategory, string> = {
  principal: "principal / head of school", "vice-principal": "vice principal / deputy head", teacher: "teacher", administrative: "school administrative / office staff",
};

const TTL_HOURS = 6;

// Create the cache table on first use, so this works even before `npm run db:migrate` is re-run.
let cacheReady: Promise<unknown> | null = null;
const ensureCache = () =>
  (cacheReady ??= query(`CREATE TABLE IF NOT EXISTS ext_job_cache (key TEXT PRIMARY KEY, data JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`).catch((e) => {
    cacheReady = null;
    throw e;
  }));
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : "");

export function isAdzunaConfigured() {
  return Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
}

export async function searchGlobalJobs(p: GlobalParams): Promise<GlobalSearch> {
  const params = {
    category: p.category,
    country: p.country.trim(),
    city: (p.city ?? "").trim(),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    page: Math.min(Math.max(p.page ?? 1, 1), 5),
  };
  const useAdzuna = isAdzunaConfigured() && Boolean(ADZUNA[params.country]);
  const provider: GlobalSearch["provider"] = useAdzuna ? "adzuna" : "web";
  const key = createHash("sha256").update(JSON.stringify({ provider, ...params }).toLowerCase()).digest("hex");

  await ensureCache();
  const cached = await queryOne<{ data: GlobalSearch }>(
    `SELECT data FROM ext_job_cache WHERE key=$1 AND fetched_at > now() - ($2 || ' hours')::interval`,
    [key, String(TTL_HOURS)],
  );
  if (cached) return { ...cached.data, cached: true };

  let result: GlobalSearch = useAdzuna ? await fromAdzuna(params) : await fromWeb(params);
  // Adzuna sometimes has nothing for niche searches; fall back to the web.
  if (useAdzuna && result.jobs.length === 0) result = await fromWeb(params);

  if (result.jobs.length) {
    await query(
      `INSERT INTO ext_job_cache (key, data, fetched_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, fetched_at=now()`,
      [key, JSON.stringify(result)],
    );
  }
  return result;
}

async function fromAdzuna(p: Required<GlobalParams>): Promise<GlobalSearch> {
  const meta = ADZUNA[p.country];
  const terms = TERMS[meta.cc === "gb" ? "gb" : meta.lang ?? "en"];
  const what = [terms[p.category], p.keywords].filter(Boolean).join(" ");
  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${meta.cc}/search/${p.page}`);
  url.search = new URLSearchParams({
    app_id: process.env.ADZUNA_APP_ID!,
    app_key: process.env.ADZUNA_APP_KEY!,
    results_per_page: "20",
    what,
    ...(p.city ? { where: p.city } : {}),
    sort_by: "date",
    "content-type": "application/json",
  }).toString();

  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`Adzuna error ${res.status}`);
  const data = (await res.json()) as { results?: Record<string, unknown>[] };
  const money = (n: unknown) => (typeof n === "number" && n > 0 ? `${meta.currency}${Math.round(n).toLocaleString("en-US")}` : null);
  const jobs: GlobalJob[] = (data.results ?? []).map((r) => {
    const min = money(r.salary_min);
    const max = money(r.salary_max);
    return {
      title: clean(r.title),
      employer: clean((r.company as { display_name?: string } | undefined)?.display_name) || null,
      location: clean((r.location as { display_name?: string } | undefined)?.display_name) || p.country,
      salary: min && max && min !== max ? `${min} – ${max} / year` : min ? `${min} / year` : null,
      posted: typeof r.created === "string" ? r.created.slice(0, 10) : null,
      summary: clean(r.description).slice(0, 260) || null,
      url: String(r.redirect_url ?? ""),
      source: "Adzuna",
    };
  }).filter((j) => j.title && j.url.startsWith("http"));
  return { provider: "adzuna", jobs };
}

async function fromWeb(p: Required<GlobalParams>): Promise<GlobalSearch> {
  const place = [p.city, p.country].filter(Boolean).join(", ");
  const role = [p.keywords, ROLE_LABEL[p.category]].filter(Boolean).join(" ");
  const prompt = `Use Google Search to find school job vacancies for: ${role} in ${place}.
Today's date: ${new Date().toISOString().slice(0, 10)}. Only include vacancies that are currently open (not expired) and advertised on a real web page you found.
List up to 10. Output one vacancy per line in exactly this format, and nothing else:
JOB: <job title> | <school or employer> | <city, country> | <salary, or -> | <date posted or closing date, or ->
If you find no open vacancies, output exactly: NONE`;

  const res = await gemini().models.generateContent({
    model: process.env.GEMINI_SEARCH_MODEL || GEMINI_MODEL,
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], abortSignal: AbortSignal.timeout(35_000) },
  });

  const md = res.candidates?.[0]?.groundingMetadata;
  const chunks = md?.groundingChunks ?? [];
  const supports = md?.groundingSupports ?? [];
  const lines = (res.text ?? "").split("\n").map((l) => l.trim()).filter((l) => /^\**JOB:/i.test(l));

  const seen = new Set<string>();
  const jobs: GlobalJob[] = [];
  for (const line of lines) {
    // Find the search results Gemini says this line came from.
    const idx = supports
      .filter((s) => {
        const t = (s.segment?.text ?? "").trim();
        return t.length > 8 && (line.includes(t) || t.includes(line.replace(/^\**JOB:\s*/i, "").slice(0, 40)));
      })
      .flatMap((s) => s.groundingChunkIndices ?? []);
    const chunk = idx.map((i) => chunks[i]?.web).find((w) => w?.uri);
    if (!chunk?.uri) continue; // not backed by a real search result → drop it

    const [title, employer, location, salary, posted] = line.replace(/^\**JOB:\s*/i, "").replace(/\*+$/, "").split("|").map((x) => clean(x));
    if (!title) continue;
    const dedupe = `${title}|${employer}`.toLowerCase();
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const dash = (v: string) => (v && v !== "-" ? v : null);
    jobs.push({
      title,
      employer: dash(employer),
      location: dash(location) ?? place,
      salary: dash(salary),
      posted: dash(posted),
      summary: null,
      url: chunk.uri,
      source: chunk.domain || chunk.title || "web",
    });
  }
  return {
    provider: "web",
    jobs,
    searchWidget: md?.searchEntryPoint?.renderedContent ?? null,
    note: jobs.length ? undefined : "No open vacancies found on the web for this search right now.",
  };
}
