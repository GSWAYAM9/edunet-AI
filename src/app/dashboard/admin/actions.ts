"use server";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { notify } from "@/lib/notify";
import { requireAdmin } from "@/lib/admin";

function s(fd: FormData, key: string, max = 500): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function req(fd: FormData, key: string, max = 500): string {
  const v = s(fd, key, max);
  if (!v) throw new Error(`${key} is required`);
  return v;
}
function int(fd: FormData, key: string, fallback: number): number {
  const v = parseInt(s(fd, key, 12), 10);
  return Number.isFinite(v) ? v : fallback;
}
function url(fd: FormData, key = "link"): string | null {
  const v = s(fd, key, 500);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    throw new Error("Link must be a full web address starting with https://");
  }
}
function id(fd: FormData): number {
  const v = parseInt(s(fd, "id", 12), 10);
  if (!Number.isInteger(v) || v <= 0) throw new Error("Invalid id");
  return v;
}
const done = (tab: string) => revalidatePath("/dashboard/admin") || revalidatePath(`/dashboard/${tab}`);

export async function addExam(fd: FormData) {
  await requireAdmin();
  const gmin = Math.min(Math.max(int(fd, "grade_min", 1), 1), 12);
  const gmax = Math.min(Math.max(int(fd, "grade_max", 12), gmin), 12);
  await query(
    `INSERT INTO exams (title, category, grades, grade_min, grade_max, organizer, exam_date, fee, mode, description, link)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [req(fd, "title", 160), req(fd, "category", 40), `${gmin}-${gmax}`, gmin, gmax, req(fd, "organizer", 160),
     s(fd, "exam_date", 10) || null, s(fd, "fee", 60) || null, s(fd, "mode", 20) || null, req(fd, "description", 2000), url(fd)],
  );
  done("exams");
}

export async function addTour(fd: FormData) {
  await requireAdmin();
  await query(
    `INSERT INTO tours (title, destination, region, duration_days, price_per_student, min_group, grades, highlights, description, link)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [req(fd, "title", 160), req(fd, "destination", 160), req(fd, "region", 20), Math.max(1, int(fd, "duration_days", 1)),
     req(fd, "price_per_student", 80), Math.max(1, int(fd, "min_group", 1)), s(fd, "grades", 20) || null,
     req(fd, "highlights", 500), req(fd, "description", 2000), url(fd)],
  );
  done("tours");
}

export async function addTraining(fd: FormData) {
  await requireAdmin();
  await query(
    `INSERT INTO trainings (title, provider, audience, format, duration, certification, price, description, link)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [req(fd, "title", 160), req(fd, "provider", 160), req(fd, "audience", 30), req(fd, "format", 20), req(fd, "duration", 60),
     fd.get("certification") === "on", s(fd, "price", 60) || null, req(fd, "description", 2000), url(fd)],
  );
  done("training");
}

export async function addUniversity(fd: FormData) {
  await requireAdmin();
  await query(
    `INSERT INTO universities (name, country, programs, intake, tuition, ranking, description, link) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [req(fd, "name", 160), req(fd, "country", 60), req(fd, "programs", 300), s(fd, "intake", 60) || null,
     s(fd, "tuition", 120) || null, s(fd, "ranking", 60) || null, req(fd, "description", 2000), url(fd)],
  );
  done("abroad");
}

export async function addEvent(fd: FormData) {
  const u = await requireAdmin();
  const when = new Date(req(fd, "starts_at", 40));
  if (Number.isNaN(when.getTime())) throw new Error("Invalid date");
  await query(
    `INSERT INTO events (user_id, title, kind, starts_at, location, organizer, description, link) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [u.id, req(fd, "title", 160), req(fd, "kind", 20), when, req(fd, "location", 120), req(fd, "organizer", 160), req(fd, "description", 2000), url(fd)],
  );
  done("events");
}

const DELETABLE: Record<string, { table: string; path: string }> = {
  exam: { table: "exams", path: "exams" },
  tour: { table: "tours", path: "tours" },
  training: { table: "trainings", path: "training" },
  university: { table: "universities", path: "abroad" },
  event: { table: "events", path: "events" },
  job: { table: "jobs", path: "jobs" },
  vendor: { table: "vendor_listings", path: "vendors" },
  partnership: { table: "partnerships", path: "partnerships" },
  post: { table: "posts", path: "network" },
  requirement: { table: "school_requirements", path: "requirements" },
  offer: { table: "vendor_offers", path: "vendors" },
  free: { table: "free_items", path: "vendors" },
};
const ENQUIRY_TYPE: Record<string, string> = { tour: "tour", university: "abroad", vendor: "quote", partnership: "partnership" };
const ENROLL_TYPE: Record<string, string> = { exam: "exam", training: "training", event: "event" };

/** Removes any listing (also used for moderation of user content). */
export async function adminDelete(fd: FormData) {
  await requireAdmin();
  const kind = s(fd, "kind", 20);
  const target = DELETABLE[kind];
  if (!target) throw new Error("Bad kind");
  const itemId = id(fd);
  await query(`DELETE FROM ${target.table} WHERE id=$1`, [itemId]);
  if (ENQUIRY_TYPE[kind]) await query(`DELETE FROM enquiries WHERE item_type=$1 AND item_id=$2`, [ENQUIRY_TYPE[kind], itemId]);
  if (ENROLL_TYPE[kind]) await query(`DELETE FROM enrollments WHERE item_type=$1 AND item_id=$2`, [ENROLL_TYPE[kind], itemId]);
  done(target.path);
}

export async function setEnquiryStatus(fd: FormData) {
  await requireAdmin();
  const status = req(fd, "status", 20);
  if (!["open", "contacted", "closed"].includes(status)) throw new Error("Bad status");
  await query(`UPDATE enquiries SET status=$1 WHERE id=$2 AND item_type IN ('tour','abroad')`, [status, id(fd)]);
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/tours");
  revalidatePath("/dashboard/abroad");
}

/** Approves content the Content Moderation AI held for review, and tells the author. */
export async function adminApprove(fd: FormData) {
  await requireAdmin();
  const target = DELETABLE[s(fd, "kind", 20)];
  if (!target || !["jobs", "vendor_listings", "partnerships", "posts", "events", "school_requirements", "vendor_offers", "free_items"].includes(target.table)) throw new Error("Bad kind");
  const owner = target.table === "jobs" ? "posted_by" : "user_id";
  const rows = await query<{ uid: string | null }>(`UPDATE ${target.table} SET moderation='ok', mod_reason=NULL WHERE id=$1 RETURNING ${owner} AS uid`, [id(fd)]);
  if (rows[0]?.uid) await notify(rows[0].uid, "moderation", "Your post was approved and is now visible", null, `/dashboard/${target.path}`);
  done(target.path);
}
