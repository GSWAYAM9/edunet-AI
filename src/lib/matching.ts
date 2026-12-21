import "server-only";
import { query } from "./db";

/**
 * Matching AI for jobs, candidates, connections, education and vendors.
 * Transparent scoring: every match comes with the reasons it was chosen, so members can trust it.
 */

export type Member = {
  id: string; name?: string | null; role?: string | null; designation?: string | null; organization?: string | null;
  board?: string | null; country?: string | null; city?: string | null; experienceYears?: number | null;
  bio?: string | null; interests?: string | null; vendorCategory?: string | null; schoolType?: string | null;
};
export type Scored<T> = T & { score: number; reasons: string[] };

const SUBJECTS = [
  "mathematics", "maths", "math", "physics", "chemistry", "biology", "science", "english", "hindi", "sanskrit", "french", "german",
  "spanish", "social science", "history", "geography", "economics", "commerce", "accountancy", "business studies", "computer science",
  "computer", "informatics", "ai", "robotics", "art", "music", "dance", "physical education", "sports", "psychology", "political science",
  "environmental", "evs", "primary", "pre-primary", "kindergarten", "special education", "counsellor", "librarian",
];
const lc = (s: unknown) => (typeof s === "string" ? s.toLowerCase() : "");
export const subjectsIn = (...texts: unknown[]) => {
  const t = texts.map(lc).join(" ");
  const found = SUBJECTS.filter((s) => new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t));
  // Normalise maths spellings.
  return [...new Set(found.map((s) => (s === "maths" || s === "math" ? "mathematics" : s === "computer" ? "computer science" : s)))];
};
const sameText = (a?: string | null, b?: string | null) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
const interestList = (m: Member) => (m.interests ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const isSchoolSide = (role?: string | null) => role === "principal" || role === "school";

// ───────────── Job Matching AI ─────────────
type JobRow = {
  id: number; title: string; category: string; subject: string | null; school_name: string; country: string; city: string | null;
  board: string | null; salary: string | null; accommodation: boolean; experience_min: number; description: string; created_at: string;
  posted_by: string | null;
};

export function scoreJobForMember(job: JobRow, m: Member): Scored<JobRow> {
  const reasons: string[] = [];
  let score = 0;
  const wants = m.role === "teacher" ? ["teacher"] : isSchoolSide(m.role) ? ["principal", "vice-principal"] : [];
  if (wants.includes(job.category)) { score += 30; reasons.push(job.category === "teacher" ? "Teaching role" : "Leadership role"); }
  else if (m.role === "teacher" && job.category === "vice-principal" && (m.experienceYears ?? 0) >= 10) { score += 15; reasons.push("Step up to leadership"); }
  else return { ...job, score: 0, reasons: [] };

  const mine = subjectsIn(m.designation, m.bio, m.interests);
  const theirs = subjectsIn(job.subject, job.title, job.description);
  const common = mine.filter((s) => theirs.includes(s));
  if (common.length) { score += 25; reasons.push(`Your subject: ${common[0]}`); }
  else if (job.category === "teacher" && mine.length && theirs.length) score -= 15;

  if (sameText(job.board, m.board)) { score += 15; reasons.push(`${job.board} board`); }
  if (sameText(job.city, m.city)) { score += 15; reasons.push(`In ${job.city}`); }
  else if (sameText(job.country, m.country)) { score += 8; reasons.push(`In ${job.country}`); }

  const exp = m.experienceYears ?? null;
  if (exp !== null) {
    if (exp >= job.experience_min) { score += 15; if (job.experience_min) reasons.push(`Your ${exp} yrs meets ${job.experience_min}+`); }
    else score -= 20;
  }
  if (job.accommodation && !sameText(job.city, m.city)) reasons.push("Accommodation provided");
  return { ...job, score: Math.max(0, Math.min(100, score)), reasons };
}

export async function jobsMatchingMember(m: Member, limit = 20) {
  const jobs = await query<JobRow>(
    `SELECT j.* FROM jobs j WHERE j.moderation='ok' AND (j.posted_by IS NULL OR j.posted_by <> $1)
       AND NOT EXISTS (SELECT 1 FROM job_applications a WHERE a.job_id=j.id AND a.user_id=$1)
     ORDER BY j.created_at DESC LIMIT 400`,
    [m.id],
  );
  return jobs.map((j) => scoreJobForMember(j, m)).filter((j) => j.score >= 30).sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Members who would be a good fit for a job (for the school that posted it). */
export async function candidatesForJob(job: JobRow, limit = 10) {
  const roles = job.category === "teacher" ? ["teacher"] : ["principal", "teacher"];
  const members = await query<Member>(
    `SELECT id, name, role, designation, organization, board, country, city, "experienceYears", bio, interests
     FROM "user" WHERE role = ANY($1::text[]) AND id <> COALESCE($2,'') LIMIT 2000`,
    [roles, job.posted_by],
  );
  return members
    .map((m) => ({ member: m, ...scoreJobForMember(job, { ...m, role: job.category === "teacher" ? "teacher" : "principal" }) }))
    .filter((r) => r.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => ({ ...r.member, score: r.score, reasons: r.reasons }));
}

// ───────────── Connection AI ─────────────
export async function suggestConnections(m: Member, limit = 12) {
  const rows = await query<Member & { mutual: number; image: string | null }>(
    `SELECT u.id, u.name, u.image, u.role, u.designation, u.organization, u.board, u.country, u.city, u."experienceYears", u.interests, u."vendorCategory",
            (SELECT count(*) FROM follows f1 JOIN follows f2 ON f2.follower_id=f1.following_id
              WHERE f1.follower_id=$1 AND f2.following_id=u.id)::int AS mutual
     FROM "user" u
     WHERE u.id <> $1 AND u.onboarded AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=u.id)
     ORDER BY u."createdAt" DESC LIMIT 1500`,
    [m.id],
  );
  const myInterests = interestList(m);
  const mySubjects = subjectsIn(m.designation, m.bio, m.interests);
  const scored = rows.map((u) => {
    const reasons: string[] = [];
    let score = 0;
    if (u.mutual > 0) { score += Math.min(30, u.mutual * 10); reasons.push(`${u.mutual} mutual connection${u.mutual > 1 ? "s" : ""}`); }
    if (sameText(u.city, m.city)) { score += 20; reasons.push(`Also in ${u.city}`); }
    else if (sameText(u.country, m.country)) score += 6;
    if (sameText(u.board, m.board) && u.role !== "vendor") { score += 12; reasons.push(`${u.board} school`); }
    // Role pairs that work together.
    const pair = `${m.role}>${u.role}`;
    if (["principal>principal", "school>principal", "principal>school"].includes(pair)) { score += 15; reasons.push("Fellow school leader"); }
    if (["teacher>principal", "teacher>school"].includes(pair)) { score += 12; reasons.push("School leader"); }
    if (["principal>teacher", "school>teacher"].includes(pair)) { score += 10; reasons.push("Teacher"); }
    if (["teacher>teacher"].includes(pair)) {
      const common = subjectsIn(u.designation, u.interests).filter((s) => mySubjects.includes(s));
      score += common.length ? 15 : 6;
      if (common.length) reasons.push(`Also teaches ${common[0]}`);
    }
    if (isSchoolSide(m.role) && u.role === "vendor" && myInterests.includes("vendors")) { score += 10; reasons.push(`${u.vendorCategory ?? "Education"} supplier`); }
    if (m.role === "vendor" && isSchoolSide(u.role)) { score += 15; reasons.push("School decision-maker"); }
    const shared = interestList(u).filter((i) => myInterests.includes(i));
    if (shared.length) { score += Math.min(12, shared.length * 4); reasons.push("Shared interests"); }
    return { ...u, score, reasons: reasons.slice(0, 3) };
  });
  return scored.filter((s) => s.score >= 10).sort((a, b) => b.score - a.score).slice(0, limit);
}

// ───────────── Education AI ─────────────
export async function educationFor(m: Member) {
  const audience = isSchoolSide(m.role) ? "Principals" : m.role === "teacher" ? "Teachers" : null;
  const mySubjects = subjectsIn(m.designation, m.bio, m.interests);
  const trainings = await query<{ id: number; title: string; provider: string; audience: string; format: string; duration: string; price: string | null; description: string; enrolled: boolean }>(
    `SELECT t.*, EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id) AS enrolled FROM trainings t LIMIT 300`,
    [m.id],
  );
  const courses = trainings
    .filter((t) => !t.enrolled)
    .map((t) => {
      const reasons: string[] = [];
      let score = 0;
      if (audience && t.audience === audience) { score += 40; reasons.push(`For ${audience.toLowerCase()}`); }
      const common = subjectsIn(t.title, t.description).filter((s) => mySubjects.includes(s));
      if (common.length) { score += 30; reasons.push(`Matches ${common[0]}`); }
      if (/ai|artificial intelligence/i.test(t.title) && interestList(m).includes("ai-teacher")) { score += 10; reasons.push("You're interested in AI"); }
      if (/free/i.test(t.price ?? "")) { score += 5; reasons.push("Free"); }
      return { ...t, score, reasons };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  // Competitions: match grades the school actually has (from School ERP) or the teacher's subject.
  const grades = await query<{ g: number }>(
    `SELECT DISTINCT NULLIF(regexp_replace(grade, '\\D', '', 'g'), '')::int AS g FROM erp_students WHERE owner_id=$1 AND admission_status='enrolled'`,
    [m.id],
  ).catch(() => []);
  const gradeSet = grades.map((x) => x.g).filter((x) => Number.isFinite(x));
  const examsRaw = await query<{ id: number; title: string; category: string; grades: string; grade_min: number; grade_max: number; organizer: string; exam_date: string | null; fee: string | null; description: string }>(
    `SELECT * FROM exams WHERE exam_date IS NULL OR exam_date >= CURRENT_DATE ORDER BY exam_date NULLS LAST LIMIT 300`,
  );
  const competitions = examsRaw
    .map((e) => {
      const reasons: string[] = [];
      let score = 10;
      const covered = gradeSet.filter((g) => g >= e.grade_min && g <= e.grade_max);
      if (covered.length) { score += 30 + Math.min(20, covered.length * 4); reasons.push(`Fits your Grade ${covered.slice(0, 3).join(", ")} students`); }
      const common = subjectsIn(e.title, e.category, e.description).filter((s) => mySubjects.includes(s));
      if (common.length) { score += 25; reasons.push(`For ${common[0]} students`); }
      if (e.category === "Scholarship") reasons.push("Scholarship");
      return { ...e, score, reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const events = await query<{ id: number; title: string; kind: string; starts_at: string; location: string; organizer: string }>(
    `SELECT id, title, kind, starts_at, location, organizer FROM events
     WHERE starts_at >= now() AND moderation='ok'
       AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='event' AND e.item_id=events.id)
     ORDER BY (location ILIKE $2 OR location ILIKE 'online') DESC, starts_at LIMIT 5`,
    [m.id, `%${m.city ?? "~"}%`],
  );
  return { courses, competitions, events };
}

// ───────────── Vendor Matching AI ─────────────
export async function vendorsForRequirement(req: { title: string; category: string; description: string; location?: string | null; user_id: string }, limit = 10) {
  const listings = await query<{ id: number; user_id: string | null; company: string; category: string; title: string; description: string; price_range: string | null; country: string | null; rating: string | null }>(
    `SELECT id, user_id, company, category, title, description, price_range, country, rating FROM vendor_listings WHERE moderation='ok' LIMIT 2000`,
  );
  const words = new Set(`${req.title} ${req.description}`.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const scored = listings.map((l) => {
    const reasons: string[] = [];
    let score = 0;
    if (l.category === req.category) { score += 50; reasons.push(`${l.category} supplier`); }
    const lw = new Set(`${l.title} ${l.description}`.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const overlap = [...words].filter((w) => lw.has(w)).length;
    if (overlap) { score += Math.min(30, overlap * 6); reasons.push("Matches your description"); }
    if (req.location && l.country && req.location.toLowerCase().includes(l.country.toLowerCase())) { score += 10; reasons.push(`Serves ${l.country}`); }
    if (l.rating) score += Number(l.rating);
    return { ...l, score, reasons };
  });
  // One best listing per vendor.
  const best = new Map<string, (typeof scored)[number]>();
  for (const s of scored.filter((x) => x.score >= 30 && x.user_id !== req.user_id)) {
    const k = s.user_id ?? `listing-${s.id}`;
    if (!best.has(k) || best.get(k)!.score < s.score) best.set(k, s);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Categories a vendor sells in: their profile category plus their listings. */
export async function vendorCategories(vendorId: string, profileCategory?: string | null) {
  const rows = await query<{ category: string }>(`SELECT DISTINCT category FROM vendor_listings WHERE user_id=$1`, [vendorId]);
  return [...new Set([profileCategory, ...rows.map((r) => r.category)].filter(Boolean) as string[])];
}

// ───────────── Marketing AI ─────────────
/** Schools a vendor should reach: open requirements in their categories first, then schools interested in vendors. */
export async function marketingTargets(vendorId: string, categories: string[], limit = 50) {
  const rows = await query<{ id: string; name: string; organization: string | null; city: string | null; country: string | null; board: string | null; studentStrength: number | null; open_reqs: number; interested: boolean }>(
    `SELECT u.id, u.name, u.organization, u.city, u.country, u.board, u."studentStrength",
            (SELECT count(*) FROM school_requirements r WHERE r.user_id=u.id AND r.status='open' AND r.category = ANY($2::text[]))::int AS open_reqs,
            (COALESCE(u.interests,'') ILIKE '%vendors%') AS interested
     FROM "user" u WHERE u.role IN ('principal','school') AND u.id <> $1 LIMIT 3000`,
    [vendorId, categories],
  );
  return rows
    .map((r) => {
      const reasons: string[] = [];
      let score = 0;
      if (r.open_reqs) { score += 60; reasons.push(`${r.open_reqs} open requirement${r.open_reqs > 1 ? "s" : ""} in your category`); }
      if (r.interested) { score += 25; reasons.push("Interested in vendors"); }
      if ((r.studentStrength ?? 0) >= 1000) { score += 10; reasons.push(`${r.studentStrength} students`); }
      return { ...r, score, reasons };
    })
    .filter((r) => r.score >= 25)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
