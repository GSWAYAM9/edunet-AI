import "server-only";
import type { FunctionDeclaration } from "@google/genai";
import { query } from "./db";
import { todayISO } from "@/lib/time";
import { GLOBAL_COUNTRIES, searchGlobalJobs, type JobCategory } from "./global-jobs";

/**
 * Tools the AI Assistant can call to match a principal's request against
 * live platform data (registered members, jobs, vendors, schools, catalogues).
 */

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const COUNTRY_ALIASES: Record<string, string> = {
  uae: "United Arab Emirates", emirates: "United Arab Emirates", uk: "United Kingdom", britain: "United Kingdom",
  england: "United Kingdom", usa: "United States", us: "United States", america: "United States",
};
const country = (v: unknown) => {
  const s = str(v);
  return s ? COUNTRY_ALIASES[s.toLowerCase().replace(/\./g, "")] ?? s : null;
};
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Builds a WHERE clause of ILIKE filters + an OR'd keyword search over columns. */
class Where {
  parts: string[] = [];
  params: unknown[] = [];
  add(sqlWithQ: string, value: unknown) {
    this.params.push(value);
    this.parts.push(sqlWithQ.replaceAll("?", `$${this.params.length}`));
  }
  raw(sql: string) {
    this.parts.push(sql);
  }
  ilike(col: string, v: string | null) {
    if (v) this.add(`${col} ILIKE ?`, `%${v}%`);
  }
  keywords(cols: string[], v: string | null) {
    if (!v) return;
    const words = v.split(/[\s,]+/).filter((w) => w.length >= 2).slice(0, 6);
    if (!words.length) return;
    const ors: string[] = [];
    for (const w of words) {
      this.params.push(`%${w}%`);
      const p = `$${this.params.length}`;
      ors.push(...cols.map((c) => `${c} ILIKE ${p}`));
    }
    this.parts.push(`(${ors.join(" OR ")})`);
  }
  toString() {
    return this.parts.length ? `WHERE ${this.parts.join(" AND ")}` : "";
  }
}

const S = (properties: Record<string, unknown>) => ({ type: "object", properties });
const t = (description: string) => ({ type: "string", description });
const n = (description: string) => ({ type: "number", description });

export const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "search_people",
    description:
      "Search registered members of the network (principals, teachers, school representatives, vendors) — e.g. to find an experienced mathematics teacher for a CBSE school.",
    parametersJsonSchema: S({
      role: t("principal | teacher | school | vendor | professional"),
      keywords: t("Free text such as subject, designation, skills"),
      country: t("Country"),
      city: t("City"),
      board: t("Curriculum board e.g. CBSE, ICSE, IB, IGCSE"),
      min_experience: n("Minimum years of experience"),
    }),
  },
  {
    name: "search_jobs",
    description: "Search the global job portal for principal, vice-principal, teacher and administrative vacancies.",
    parametersJsonSchema: S({
      category: t("principal | vice-principal | teacher | administrative"),
      keywords: t("Subject or other keywords"),
      country: t("Country e.g. UAE, India, Qatar"),
      city: t("City e.g. Dubai"),
      board: t("Board e.g. CBSE, IB"),
      accommodation: { type: "boolean", description: "Only jobs that include accommodation" },
    }),
  },
  {
    name: "search_global_jobs",
    description:
      "Search LIVE vacancies at schools worldwide from job sites and school websites (outside this platform). Use together with search_jobs for any job/vacancy request. Results include an apply link.",
    parametersJsonSchema: S({
      category: t("principal | vice-principal | teacher | administrative"),
      country: t(`Country name, one of: ${GLOBAL_COUNTRIES.join(", ")}`),
      city: t("City (optional)"),
      keywords: t("Subject or other keywords, e.g. Mathematics, IB, CBSE (optional)"),
    }),
  },
  {
    name: "search_vendors",
    description: "Search the vendor marketplace (ERP software, smart classrooms, labs, uniforms, transport, etc.).",
    parametersJsonSchema: S({
      category: t("e.g. School ERP, Smart Classroom, Lab Equipment, STEM & Robotics, Furniture, Uniforms, Transport, Security"),
      keywords: t("Free text"),
      country: t("Country"),
      limit: n("Maximum results, default 8"),
    }),
  },
  {
    name: "search_partnerships",
    description: "Find schools seeking sister-school, student exchange, cultural, teacher exchange or joint-project partnerships.",
    parametersJsonSchema: S({ kind: t("Sister School | Student Exchange | Cultural Exchange | Teacher Exchange | Joint Project"), country: t("Country"), keywords: t("Free text") }),
  },
  {
    name: "search_exams",
    description: "Find competitive examinations, olympiads and scholarships by grade and category.",
    parametersJsonSchema: S({ grade: n("Student grade 1-12"), category: t("Space Science | AI | Mathematics | Science | Olympiad | Scholarship"), keywords: t("Free text") }),
  },
  {
    name: "search_tours",
    description: "Find educational tours (NASA, ISRO, Europe, Asia) and student exchange trips.",
    parametersJsonSchema: S({ region: t("USA | India | Europe | Asia | Exchange"), keywords: t("e.g. NASA, ISRO, robotics"), group_size: n("Number of students travelling") }),
  },
  {
    name: "search_trainings",
    description: "Find teacher training, leadership and certification programmes.",
    parametersJsonSchema: S({ audience: t("Principals | Teachers | Admin staff"), keywords: t("Free text") }),
  },
  {
    name: "search_universities",
    description: "Find universities abroad for student admissions.",
    parametersJsonSchema: S({ country: t("Country"), keywords: t("Programme e.g. Engineering, Medicine") }),
  },
  {
    name: "search_events",
    description: "Find upcoming conferences, webinars and workshops.",
    parametersJsonSchema: S({ kind: t("Conference | Webinar | Workshop"), keywords: t("Free text") }),
  },
  {
    name: "get_my_school_stats",
    description:
      "Get the signed-in user's own School ERP summary: students, fees collected/pending, attendance today, staff list. Use for reports such as teacher performance evaluations or fee summaries.",
    parametersJsonSchema: S({}),
  },
];

export async function runTool(name: string, args: Args, userId: string): Promise<unknown> {
  const w = new Where();
  switch (name) {
    case "search_people": {
      w.add(`id <> ?`, userId);
      w.ilike("role", str(args.role));
      w.ilike("country", country(args.country));
      w.ilike("city", str(args.city));
      w.ilike("board", str(args.board));
      const minExp = num(args.min_experience);
      if (minExp !== null) w.add(`COALESCE("experienceYears",0) >= ?`, minExp);
      w.keywords(["name", "designation", "organization", "bio", "interests", "\"vendorCategory\""], str(args.keywords));
      return query(
        `SELECT id, name, role, designation, organization, board, country, city, "experienceYears" AS experience_years, bio
         FROM "user" ${w} ORDER BY "experienceYears" DESC NULLS LAST LIMIT 10`,
        w.params,
      );
    }
    case "search_jobs": {
      w.raw("moderation = 'ok'");
      w.ilike("category", str(args.category));
      w.ilike("country", country(args.country));
      w.ilike("city", str(args.city));
      w.ilike("board", str(args.board));
      if (args.accommodation === true) w.add("accommodation = ?", true);
      w.keywords(["title", "subject", "description", "school_name"], str(args.keywords));
      return query(
        `SELECT id, title, category, subject, school_name, country, city, board, salary, accommodation, experience_min
         FROM jobs ${w} ORDER BY created_at DESC LIMIT 10`,
        w.params,
      );
    }
    case "search_global_jobs": {
      const cat = str(args.category) as JobCategory | null;
      const c = country(args.country);
      if (!c || !GLOBAL_COUNTRIES.includes(c)) return { error: `Country must be one of: ${GLOBAL_COUNTRIES.join(", ")}` };
      const r = await searchGlobalJobs({
        category: cat && ["principal", "vice-principal", "teacher", "administrative"].includes(cat) ? cat : "teacher",
        country: c,
        city: str(args.city) ?? undefined,
        keywords: str(args.keywords) ?? undefined,
      });
      return { source: r.provider === "adzuna" ? "Adzuna job search" : "Google Search", vacancies: r.jobs.slice(0, 10) };
    }
    case "search_vendors": {
      w.raw("moderation = 'ok'");
      w.ilike("category", str(args.category));
      w.ilike("country", country(args.country));
      w.keywords(["company", "title", "description", "category"], str(args.keywords));
      const limit = Math.min(num(args.limit) ?? 8, 15);
      return query(
        `SELECT id, company, category, title, description, price_range, country, rating
         FROM vendor_listings ${w} ORDER BY rating DESC LIMIT ${limit}`,
        w.params,
      );
    }
    case "search_partnerships": {
      w.raw("moderation = 'ok'");
      w.ilike("kind", str(args.kind));
      w.ilike("country", country(args.country));
      w.keywords(["school_name", "description", "kind"], str(args.keywords));
      return query(`SELECT id, school_name, country, kind, grades, description FROM partnerships ${w} LIMIT 10`, w.params);
    }
    case "search_exams": {
      const g = num(args.grade);
      if (g !== null) {
        w.add("grade_min <= ?", g);
        w.add("grade_max >= ?", g);
      }
      w.ilike("category", str(args.category));
      w.keywords(["title", "description", "category"], str(args.keywords));
      return query(
        `SELECT id, title, category, grades, organizer, exam_date, fee, mode, description FROM exams ${w} ORDER BY exam_date LIMIT 12`,
        w.params,
      );
    }
    case "search_tours": {
      w.ilike("region", str(args.region));
      w.keywords(["title", "destination", "highlights", "description"], str(args.keywords));
      return query(
        `SELECT id, title, destination, region, duration_days, price_per_student, min_group, grades, highlights, description FROM tours ${w} LIMIT 8`,
        w.params,
      );
    }
    case "search_trainings": {
      w.ilike("audience", str(args.audience));
      w.keywords(["title", "description", "provider"], str(args.keywords));
      return query(`SELECT id, title, provider, audience, format, duration, certification, price, description FROM trainings ${w} LIMIT 10`, w.params);
    }
    case "search_universities": {
      w.ilike("country", country(args.country));
      w.keywords(["name", "programs", "description"], str(args.keywords));
      return query(`SELECT id, name, country, programs, intake, tuition, ranking FROM universities ${w} LIMIT 10`, w.params);
    }
    case "search_events": {
      w.raw("moderation = 'ok'");
      w.add("starts_at >= ?", new Date());
      w.ilike("kind", str(args.kind));
      w.keywords(["title", "description", "organizer"], str(args.keywords));
      return query(`SELECT id, title, kind, starts_at, location, organizer FROM events ${w} ORDER BY starts_at LIMIT 10`, w.params);
    }
    case "get_my_school_stats": {
      const [summary] = await query(
        `SELECT count(*)::int AS students,
                COALESCE(sum(fee_total),0)::float AS fees_billed,
                COALESCE(sum(fee_paid),0)::float AS fees_collected,
                count(*) FILTER (WHERE admission_status='applied')::int AS pending_admissions
         FROM erp_students WHERE owner_id = $1`,
        [userId],
      );
      const [att] = await query(
        `SELECT count(*) FILTER (WHERE a.status IN ('present','late'))::int AS present,
                count(*) FILTER (WHERE a.status='absent')::int AS absent
         FROM erp_attendance a JOIN erp_students s ON s.id=a.student_id
         WHERE s.owner_id=$1 AND a.day=$2`,
        [userId, todayISO()],
      );
      const staff = await query(`SELECT name, role, department, joined_on FROM erp_staff WHERE owner_id=$1 LIMIT 50`, [userId]);
      return { ...summary, attendance_today: att, staff };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}
