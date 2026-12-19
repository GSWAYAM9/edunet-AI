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

// Job titles schools use for each role, in the local language where it matters.
// A listing is kept only if its title contains one of these.
const TITLES: Record<string, Record<JobCategory, string[]>> = {
  en: {
    principal: ["principal", "headteacher", "head teacher", "head of school", "headmaster", "headmistress", "school director", "head of primary", "head of secondary", "superintendent"],
    "vice-principal": ["vice principal", "vice-principal", "assistant principal", "deputy head", "depute head", "deputy principal", "assistant head", "deputy headteacher", "associate principal"],
    teacher: ["teacher", "educator", "lecturer", "instructor", "tutor", "pgt", "tgt", "prt"],
    administrative: ["administrator", "administrative", "admin", "office manager", "business manager", "bursar", "registrar", "admissions", "receptionist", "secretary", "operations manager", "finance officer", "hr officer", "clerk"],
  },
  fr: {
    principal: ["directeur", "directrice", "chef d'établissement", "proviseur", "principal"],
    "vice-principal": ["adjoint", "adjointe"],
    teacher: ["enseignant", "enseignante", "professeur", "professeure", "formateur", "formatrice", "instituteur", "institutrice"],
    administrative: ["secrétaire", "administratif", "administrative", "gestionnaire", "assistant", "assistante", "comptable", "intendant"],
  },
  de: {
    principal: ["schulleiter", "schulleiterin", "schulleitung", "rektor", "rektorin", "direktor", "direktorin"],
    "vice-principal": ["stellvertretend", "konrektor", "konrektorin", "stellvertretung"],
    teacher: ["lehrer", "lehrerin", "lehrkraft", "lehrkräfte", "pädagoge", "pädagogin", "dozent", "dozentin"],
    administrative: ["sekretär", "sekretärin", "verwaltung", "sachbearbeiter", "sachbearbeiterin", "büro"],
  },
  nl: {
    principal: ["directeur", "schoolleider", "rector"], "vice-principal": ["adjunct", "conrector", "teamleider"],
    teacher: ["docent", "leraar", "leerkracht", "onderwijzer"], administrative: ["administratief", "secretaresse", "medewerker administratie", "officemanager"],
  },
  it: {
    principal: ["dirigente scolastico", "preside", "direttore"], "vice-principal": ["vicepreside", "vicario"],
    teacher: ["insegnante", "docente", "professore", "professoressa", "educatore"], administrative: ["segreteria", "amministrativo", "amministrativa", "impiegato"],
  },
  es: {
    principal: ["director", "directora"], "vice-principal": ["subdirector", "subdirectora", "jefe de estudios"],
    teacher: ["profesor", "profesora", "maestro", "maestra", "docente", "educador"], administrative: ["administrativo", "administrativa", "secretario", "secretaria", "auxiliar"],
  },
  pl: {
    principal: ["dyrektor"], "vice-principal": ["wicedyrektor"], teacher: ["nauczyciel", "nauczycielka", "lektor"], administrative: ["sekretarz", "administracja", "referent", "specjalista"],
  },
  pt: {
    principal: ["diretor", "diretora"], "vice-principal": ["vice-diretor", "vice-diretora", "coordenador"],
    teacher: ["professor", "professora", "docente", "educador"], administrative: ["secretário", "secretária", "administrativo", "assistente"],
  },
};
// Exact job titles searched in Adzuna's title field (up to 3 per search), per language / country.
const TITLE_QUERIES: Record<string, Record<JobCategory, string[]>> = {
  en: { principal: ["principal", "head of school", "headmaster"], "vice-principal": ["vice principal", "assistant principal", "deputy principal"], teacher: ["teacher"], administrative: ["school administrator", "school office", "school business manager"] },
  gb: { principal: ["headteacher", "head teacher", "principal"], "vice-principal": ["deputy headteacher", "assistant headteacher", "vice principal"], teacher: ["teacher"], administrative: ["school administrator", "school business manager", "school office"] },
  us: { principal: ["principal", "head of school", "superintendent"], "vice-principal": ["assistant principal", "vice principal", "dean of students"], teacher: ["teacher"], administrative: ["school secretary", "school administrative", "registrar"] },
  fr: { principal: ["directeur d'école", "chef d'établissement", "proviseur"], "vice-principal": ["proviseur adjoint", "principal adjoint", "directeur adjoint"], teacher: ["professeur", "enseignant"], administrative: ["secrétaire scolaire", "secrétaire d'établissement", "gestionnaire"] },
  de: { principal: ["schulleiter", "schulleitung", "rektor"], "vice-principal": ["stellvertretende schulleitung", "konrektor", "stellvertretender schulleiter"], teacher: ["lehrer", "lehrkraft"], administrative: ["schulsekretär", "schulverwaltung", "sekretariat schule"] },
  nl: { principal: ["directeur basisschool", "schoolleider", "rector"], "vice-principal": ["adjunct-directeur", "conrector", "teamleider onderwijs"], teacher: ["docent", "leerkracht"], administrative: ["administratief medewerker onderwijs", "officemanager school"] },
  it: { principal: ["dirigente scolastico", "preside", "direttore didattico"], "vice-principal": ["vicepreside", "collaboratore del dirigente"], teacher: ["insegnante", "docente"], administrative: ["segreteria scolastica", "assistente amministrativo"] },
  es: { principal: ["director de colegio", "director escolar", "director académico"], "vice-principal": ["subdirector", "jefe de estudios"], teacher: ["profesor", "maestro"], administrative: ["administrativo colegio", "secretaria colegio"] },
  pl: { principal: ["dyrektor szkoły", "dyrektor przedszkola"], "vice-principal": ["wicedyrektor"], teacher: ["nauczyciel"], administrative: ["sekretarz szkoły", "sekretarka szkoła"] },
  pt: { principal: ["diretor escolar", "diretor de escola", "diretora escolar"], "vice-principal": ["vice-diretor", "coordenador pedagógico"], teacher: ["professor"], administrative: ["secretário escolar", "auxiliar administrativo escola"] },
};

// Titles that look like a match but are a different job.
const EXCLUDE: Record<JobCategory, RegExp> = {
  principal: /assistant|deputy|depute|vice|expert|specialist|domain|examiner|moderator|principal teacher|principal lecturer|associate|adjoint|stellvertret|personal assistant|\bpa to\b|clerk|partnership|nautical|engineer|developer|consultant|analyst|scientist|architect|software|\bdata\b|product|investigator|accountant|financ|commercial|sales|marketing|recruit/,
  "vice-principal": /executive assistant|assistant to|personal assistant|\bpa to\b|clerk|engineer|developer|software|sales|recruit/,
  teacher: /recruit|sales|marketing|engineer|developer|manager(?! .*school)/,
  administrative: /teacher|lehrer|enseignant|professeur|engineer|developer|sales/,
};

// Words that show an administrative job is at a school, not anywhere else.
const SCHOOL_WORDS = ["school", "academy", "college", "education", "pupil", "student", "district", "isd", "usd", "école", "ecole", "collège", "lycée", "établissement", "schule", "gymnasium", "grundschule", "scuola", "istituto", "colegio", "escuela", "szkoła", "przedszkol", "escola", "university", "vidyalaya", "cbse", "icse"];

const norm = (t: string) => t.toLowerCase().normalize("NFC");
function titleMatches(title: string, cat: JobCategory, lang: string) {
  const t = norm(title);
  const words = [...(TITLES[lang]?.[cat] ?? []), ...(lang === "en" ? [] : TITLES.en[cat])];
  if (!words.some((w) => t.includes(norm(w)))) return false;
  // "Principal" is also a seniority level in tech/finance; teacher roles exclude coaches for sport clubs etc.
  return !EXCLUDE[cat].test(t);
}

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
  const key = createHash("sha256").update(JSON.stringify({ v: 4, provider, ...params }).toLowerCase()).digest("hex");

  await ensureCache();
  const cached = await queryOne<{ data: GlobalSearch }>(
    `SELECT data FROM ext_job_cache WHERE key=$1 AND fetched_at > now() - ($2 || ' hours')::interval`,
    [key, String(TTL_HOURS)],
  );
  if (cached) return { ...cached.data, cached: true };

  let result: GlobalSearch = useAdzuna ? await fromAdzuna(params) : await fromWeb(params);
  // Adzuna sometimes has nothing for niche searches; fall back to the web.
  if (useAdzuna && result.jobs.length === 0) {
    try {
      result = await fromWeb(params);
    } catch {
      result = { provider: "adzuna", jobs: [], note: "No open vacancies match this search right now. Try a broader keyword, another city, or no city." };
    }
  }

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
  const lang = meta.lang ?? "en";
  const money = (n: unknown) => (typeof n === "number" && n > 0 ? `${meta.currency}${Math.round(n).toLocaleString("en-US")}` : null);

  const queries = (TITLE_QUERIES[meta.cc] ?? TITLE_QUERIES[lang] ?? TITLE_QUERIES.en)[p.category];
  const call = async (titleOnly: string, education: boolean) => {
    const url = new URL(`https://api.adzuna.com/v1/api/jobs/${meta.cc}/search/${p.page}`);
    const q: Record<string, string> = {
      app_id: process.env.ADZUNA_APP_ID!,
      app_key: process.env.ADZUNA_APP_KEY!,
      results_per_page: "30",
      title_only: titleOnly,
      sort_by: "date",
      "content-type": "application/json",
    };
    if (p.keywords) q.what = p.keywords;
    if (p.city) q.where = p.city;
    if (education) q.category = "teaching-jobs";
    url.search = new URLSearchParams(q).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!res.ok) throw Object.assign(new Error(`Adzuna error ${res.status}`), { status: res.status });
    return ((await res.json()) as { results?: Record<string, unknown>[] }).results ?? [];
  };

  // One search per job title, run together, then merged (newest first, duplicates removed).
  const run = (education: boolean) => Promise.allSettled(queries.slice(0, 3).map((t) => call(t, education)));
  let batches = await run(p.category !== "administrative");
  const total = batches.reduce((n, b) => n + (b.status === "fulfilled" ? b.value.length : 0), 0);
  if (total < 5 && p.category !== "administrative") batches = await run(false); // country without that category
  if (batches.every((b) => b.status === "rejected")) throw (batches[0] as PromiseRejectedResult).reason;
  const seen = new Set<string>();
  const raw = batches
    .flatMap((b) => (b.status === "fulfilled" ? b.value : []))
    .filter((r) => {
      const company = (r.company as { display_name?: string } | undefined)?.display_name ?? "";
      const place = (r.location as { display_name?: string } | undefined)?.display_name ?? "";
      const k = norm(`${clean(r.title)}|${company}|${place}`);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => String(b.created ?? "").localeCompare(String(a.created ?? "")));

  const jobs: GlobalJob[] = raw
    .map((r) => {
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
        category: String((r.category as { tag?: string } | undefined)?.tag ?? ""),
      };
    })
    .filter((j) => j.title && j.url.startsWith("http") && titleMatches(j.title, p.category, lang))
    .filter((j) => {
      // Must be an education job: Adzuna's teaching category, or school words in the advert.
      const text = norm(`${j.title} ${j.employer ?? ""} ${j.summary ?? ""}`);
      return (p.category !== "administrative" && j.category === "teaching-jobs") || SCHOOL_WORDS.some((w) => text.includes(w));
    })
    .slice(0, 20)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    .map(({ category: _c, ...j }) => j);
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
