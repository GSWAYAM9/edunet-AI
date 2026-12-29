import "server-only";
import { createHash } from "node:crypto";
import { query, queryOne } from "./db";
import { groundedSearcher, isListingPage, linkWorks, pageShows, parseAdvertDate, resolveRedirect } from "./global-jobs";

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
  listing?: boolean; // no single-notice link was found: url is a search for the notice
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
export type TenderParams = { category: string; country: string; state?: string; city?: string; keywords?: string; lane?: number };

export const WORLDWIDE = "Worldwide";
/** Each search fans out into 5 parallel lanes; "More results" runs the next 5 (15 kinds of source in all). */
export const TENDER_LANES_PER_PAGE = 5;
export const TENDER_MAX_PAGES = 3;
export const TENDER_MAX_LANE = TENDER_LANES_PER_PAGE * TENDER_MAX_PAGES;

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

/** Each country's procurement portals. */
const COUNTRY_PORTALS: Record<string, { national: string; local: string; aggregators: string }> = {
  India: { national: "GeM (gem.gov.in, bidplus), CPPP eprocure.gov.in", local: "state e-procurement portals (e.g. Maharashtra mahatenders, Karnataka KPPP, Tamil Nadu tntenders, UP etender.up.nic.in, Delhi govtprocurement), Samagra Shiksha, KVS, NVS, state education departments, municipal corporations' school departments", aggregators: "TendersInfo, Tender Tiger, Tender247, BidAssist, TenderDetail, Tenders On Time" },
  "United States": { national: "SAM.gov, state procurement portals", local: "school districts' purchasing / bids pages, county offices of education, state education departments", aggregators: "BidNet Direct, DemandStar, Bonfire, OpenGov Procurement, Periscope / BidSync, Public Purchase, RFP Mart, GovSpend" },
  "United Kingdom": { national: "Find a Tender, Contracts Finder", local: "Public Contracts Scotland, Sell2Wales, eTendersNI, local authorities, academy trusts, universities' procurement pages", aggregators: "Tussell, Stotles, BiP Delta eSourcing, In-Tend, ProContract, Tenders Direct" },
  Ireland: { national: "eTenders (etenders.gov.ie), TED", local: "Education and Training Boards, Education Procurement Service, universities", aggregators: "Tenders Direct, TendersInfo" },
  Canada: { national: "CanadaBuys", local: "MERX, Bids&Tenders, provincial portals (BC Bid, Alberta Purchasing Connection, Ontario Tenders Portal), school boards' purchasing pages", aggregators: "Biddingo, Bids&Tenders" },
  Australia: { national: "AusTender", local: "NSW eTendering / buy.nsw, Victoria Buying for Victoria, QTenders, Tenders WA, SA Tenders, education departments, Catholic education offices", aggregators: "TenderSearch, Australian Tenders, TenderLink" },
  "New Zealand": { national: "GETS (gets.govt.nz)", local: "Ministry of Education, schools and universities", aggregators: "TenderLink" },
  "United Arab Emirates": { national: "Dubai eSupply, Abu Dhabi Government Procurement Gateway (ADGPG)", local: "ADEK, KHDA, Ministry of Education, universities, school groups", aggregators: "TendersInfo, Tenders On Time, GlobalTenders" },
  "Saudi Arabia": { national: "Etimad (tenders.etimad.sa)", local: "Ministry of Education, universities, Tatweer", aggregators: "TendersInfo, Tenders On Time, GlobalTenders" },
  Qatar: { national: "Monaqasat", local: "Ministry of Education and Higher Education, Qatar Foundation, universities", aggregators: "TendersInfo, Tenders On Time" },
  Oman: { national: "Tender Board / eTendering Oman", local: "Ministry of Education, universities", aggregators: "TendersInfo" },
  Kuwait: { national: "Central Agency for Public Tenders (CAPT)", local: "Ministry of Education, Kuwait University", aggregators: "TendersInfo" },
  Singapore: { national: "GeBIZ", local: "MOE, universities and polytechnics", aggregators: "TendersInfo" },
  Malaysia: { national: "ePerolehan (eP)", local: "Ministry of Education (KPM), universities", aggregators: "TendersInfo, Tenders On Time" },
  "South Africa": { national: "eTenders (etenders.gov.za)", local: "provincial education departments, universities, SITA", aggregators: "Tender Bulletins, OnlineTenders, EasyTenders" },
  Kenya: { national: "PPIP (tenders.go.ke)", local: "Ministry of Education, TSC, KICD, universities, county governments", aggregators: "Tenders.go.ke, TendersInfo, KenyaTenders" },
  Nigeria: { national: "Nigeria Open Contracting Portal (NOCOPO), Bureau of Public Procurement", local: "UBEC, SUBEBs, federal and state ministries of education, universities, TETFund", aggregators: "Nigerian Tenders, TendersInfo" },
  Germany: { national: "service.bund.de, TED", local: "state and municipal procurement platforms (Vergabemarktplätze), school authorities (Schulträger), universities", aggregators: "DTVP, Vergabe24, TendersInfo" },
  France: { national: "BOAMP, PLACE, TED", local: "regions, départements, communes, académies, universities (marchés publics)", aggregators: "Marchés Online, France Marchés" },
};
const GENERIC_PORTALS = { national: "the national e-procurement / tender portal", local: "regional and municipal procurement portals, education ministries and departments, school districts, universities", aggregators: "TendersInfo, Tenders On Time, GlobalTenders, Tender Impulse" };

type TenderLane = { where: string; focus: string; words: "main" | "alt" };
const REGION_LANES: TenderLane[] = [
  { where: "in India", focus: `Look on ${COUNTRY_PORTALS.India.national}, ${COUNTRY_PORTALS.India.local}.`, words: "main" },
  { where: "in the Middle East and Africa (UAE, Saudi Arabia, Qatar, Oman, Kuwait, Kenya, Nigeria, South Africa, Egypt)", focus: "Look on Etimad, Dubai eSupply, ADGPG, Monaqasat, Kenya PPIP, South Africa eTenders, Nigeria NOCOPO / UBEC, ministries of education and universities.", words: "main" },
  { where: "in the United Kingdom, Ireland and Europe", focus: "Look on Find a Tender, Contracts Finder, eTenders Ireland, TED (EU), BOAMP, service.bund.de, and universities' and academy trusts' procurement pages.", words: "main" },
  { where: "in the United States and Canada", focus: "Look on school districts' purchasing / bids pages, BidNet, DemandStar, Bonfire, OpenGov, state procurement portals, CanadaBuys, MERX and Bids&Tenders.", words: "main" },
  { where: "in Australia, New Zealand and Asia (Singapore, Malaysia, Philippines, Indonesia, Vietnam, Bangladesh, Sri Lanka, Nepal)", focus: "Look on AusTender, state tender sites, GETS, GeBIZ, ePerolehan, PhilGEPS and national education ministries.", words: "main" },
  { where: "in India", focus: `Look on tender aggregators (${COUNTRY_PORTALS.India.aggregators}) and universities' / colleges' tender pages.`, words: "alt" },
  { where: "in the Middle East and Africa", focus: "Look on tender aggregators (TendersInfo, Tenders On Time, GlobalTenders) and school groups' and universities' procurement pages.", words: "alt" },
  { where: "in the United Kingdom, Ireland and Europe", focus: "Look on aggregators and frameworks (Tussell, Stotles, In-Tend, ProContract, Tenders Direct) and further-education colleges.", words: "alt" },
  { where: "in the United States and Canada", focus: "Look on RFP aggregators (RFP Mart, Periscope, Public Purchase, GovSpend, Biddingo) and universities' and community colleges' bid pages.", words: "alt" },
  { where: "anywhere in the world", focus: "Look on donor-funded education procurement: World Bank, UNICEF, UNDP, Asian Development Bank, African Development Bank, USAID and EU-funded education projects (UNGM, dgMarket, devex).", words: "main" },
  { where: "anywhere in the world", focus: "Look for notices published in the last 14 days on any government or education procurement site.", words: "alt" },
  { where: "anywhere in the world", focus: "Look on universities' and colleges' procurement / tenders pages worldwide.", words: "main" },
  { where: "anywhere in the world", focus: "Look on private and international school groups' RFQs / supplier calls (GEMS, Nord Anglia, Cognita, Inspired, Taaleem, Aldar, Orbis, Podar, DPS) and edtech framework agreements.", words: "alt" },
  { where: "in Latin America (Brazil, Mexico, Colombia, Chile, Peru, Argentina)", focus: "Look on national procurement portals (Compras.gov.br, CompraNet, SECOP, ChileCompra) and education ministries.", words: "main" },
  { where: "anywhere in the world", focus: "Look on global tender aggregators (TendersInfo, GlobalTenders, Tenders On Time, Tender Impulse, BidDetail) for school and university notices.", words: "main" },
];
function tenderLane(country: string, state: string, lane: number): TenderLane {
  if (country === WORLDWIDE) return REGION_LANES[(lane - 1) % REGION_LANES.length];
  const c = COUNTRY_PORTALS[country] ?? GENERIC_PORTALS;
  const where = `in ${state ? `${state}, ` : ""}${country}`;
  const lanes: TenderLane[] = [
    { where, focus: `Look on the national portals: ${c.national}.`, words: "main" },
    { where, focus: `Look on regional, state and local portals and education bodies: ${c.local}.`, words: "main" },
    { where, focus: "Look on schools', school districts' / boards' and universities' own tender, purchasing, RFP and bid pages.", words: "main" },
    { where, focus: `Look on tender aggregators: ${c.aggregators}.`, words: "main" },
    { where, focus: "Look for notices published in the last 30 days on any government or education procurement site.", words: "alt" },
    { where, focus: `Look on the national portals again with other wording: ${c.national}.`, words: "alt" },
    { where, focus: `Look on regional and local portals with other wording: ${c.local}.`, words: "alt" },
    { where, focus: "Look on universities', colleges' and research institutes' procurement pages.", words: "alt" },
    { where, focus: "Look on donor-funded education projects (World Bank, UNICEF, ADB, AfDB, EU) and NGO / foundation RFPs for schools.", words: "main" },
    { where, focus: `Look on tender aggregators with other wording: ${c.aggregators}.`, words: "alt" },
    { where, focus: "Look on private school groups', trusts' and international schools' supplier calls, RFQs and EOIs.", words: "main" },
    { where, focus: "Look for annual maintenance contracts (AMC), rate contracts and framework agreements for schools and education departments.", words: "alt" },
    { where, focus: "Look for notices published in the last 7 days.", words: "main" },
    { where, focus: "Look on municipal / city corporations' and district administrations' education department tenders.", words: "alt" },
    { where, focus: "Look on any other site that lists open education tenders here, including newspapers' tender notices.", words: "main" },
  ];
  return lanes[(lane - 1) % lanes.length];
}
const ALT_WORDS = "supply of, procurement of, purchase of, rate contract for, AMC for, request for proposal, request for quotation, expression of interest, invitation to bid, framework agreement";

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

export async function searchGlobalTenders(p: TenderParams): Promise<TenderSearch> {
  const params = {
    category: p.category,
    country: p.country.trim(),
    state: p.country === WORLDWIDE ? "" : (p.state ?? "").trim().slice(0, 60),
    city: p.country === WORLDWIDE ? "" : (p.city ?? "").trim().slice(0, 60),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    lane: Math.min(Math.max(p.lane ?? 1, 1), TENDER_MAX_LANE),
  };
  const key = createHash("sha256").update(JSON.stringify({ kind: "tenders", v: 7, ...params }).toLowerCase()).digest("hex");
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

async function fromWeb(p: Required<TenderParams>): Promise<TenderSearch> {
  const worldwide = p.country === WORLDWIDE;
  const L = tenderLane(p.country, p.state, p.lane);
  const where = p.city ? `in or near ${p.city}, ${L.where.replace(/^in /, "")}` : L.where;
  const max = 12;
  const hint = L.focus;
  const what = [p.keywords, CATEGORY_TERMS[p.category] ?? p.category].filter(Boolean).join(" — ");
  const prompt = `Search Google for as many open tenders, RFPs, RFQs, EOIs or bids as you can from schools, school districts, universities, colleges or education departments ${where} for: ${what}.
Run several different searches${L.words === "alt" ? ` using procurement wording (${ALT_WORDS})` : ""}, for example "${p.keywords || p.category} tender school", "${p.keywords || p.category} RFP school district", "${p.keywords || p.category} bid university", "supply of ${p.keywords || p.category} for schools tender", and keep going until you have at least 8 notices or have truly run out.
Today's date: ${new Date().toISOString().slice(0, 10)}. Prefer notices published in the last 60 days whose bid deadline is after today.
${hint}
Rules:
- Only report notices from web pages your searches actually returned. Never invent a notice, value, quantity, date or link; if a detail isn't on the page, write -.
- Skip notices whose deadline has already passed.
- The link must be the address of that one notice as shown in your search results (not a search-results or listing page).
List up to ${max} notices. For each notice output exactly these three lines and nothing else:
TENDER: <title of what is being bought> | <buyer's actual name, e.g. Springfield Public Schools or Delhi Directorate of Education> | <city, country> | <estimated value or budget with currency, or -> | <quantity, or -> | <published date, or -> | <bid deadline, or -> | <tender / reference number, or -> | <link>
DESC: <2-3 sentences: exactly what is required — items, specifications, scope of work, delivery or contract period>
ELIG: <who can bid and how: eligibility, EMD / bid security, documents, submission method, or ->
Only if your searches found nothing at all, output exactly: NONE`;

  const deadline = Date.now() + 110_000;
  const searcher = groundedSearcher(deadline, "worldwide-tenders");
  const ask = searcher.ask;
  let res = await ask(prompt);
  let attempts = 1;
  const searched = (r: typeof res) => Boolean(r.candidates?.[0]?.groundingMetadata?.groundingChunks?.length) || /vertexaisearch\.cloud\.google\.com\/grounding-api-redirect/.test(r.text ?? "");
  if (!searched(res) && deadline - Date.now() > 12_000) {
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
  const isoDate = (v: string | undefined) => parseAdvertDate(v, p.country);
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
      let url = proposed && !/vertexaisearch/.test(proposed) && deepLink && onGroundedSite && (await linkWorks(proposed)) ? proposed : sourceUrl;
      if (isListingPage(url) && sourceUrl && !isListingPage(sourceUrl) && !/vertexaisearch/.test(sourceUrl)) url = sourceUrl;
      // Same rule as jobs: a model-composed link only beats Google's page if opening it shows this notice.
      if (url !== sourceUrl && sourceUrl && !/vertexaisearch/.test(sourceUrl) && !isListingPage(sourceUrl) && !sourceUrls.includes(url) && !(await pageShows(url, reference, title))) url = sourceUrl;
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

  // A link shared by two different notices (or a search/list page) can't be the right page for both: send people to a search for the notice instead.
  const uses = new Map<string, number>();
  for (const t of tenders) uses.set(t.url, (uses.get(t.url) ?? 0) + 1);
  for (const t of tenders) {
    if ((uses.get(t.url) ?? 0) > 1 || isListingPage(t.url) || /vertexaisearch/.test(t.url)) {
      const q = [t.title, t.buyer, t.reference, "tender"].filter(Boolean).join(" ");
      t.url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
      t.listing = true;
      t.source = t.sourceUrl ? host(t.sourceUrl) || t.source : t.source;
      if (t.sourceUrl && (uses.get(t.sourceUrl) ?? 0) > 1) t.sourceUrl = null;
    }
  }

  const diag = {
    query: `${what} | ${where} | lane ${p.lane}`, model: searcher.model(), attempts,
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
