"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { todayISO } from "@/lib/time";

// ───────── helpers ─────────
function s(fd: FormData, key: string, max = 500): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function req(fd: FormData, key: string, max = 500): string {
  const v = s(fd, key, max);
  if (!v) throw new Error(`${key} is required`);
  return v;
}
function n(fd: FormData, key: string, fallback = 0): number {
  const v = Number(s(fd, key, 20));
  return Number.isFinite(v) ? v : fallback;
}
function id(fd: FormData, key = "id"): number {
  const v = parseInt(s(fd, key, 12), 10);
  if (!Number.isInteger(v) || v <= 0) throw new Error("Invalid id");
  return v;
}

// ───────── Network ─────────
export async function createPost(fd: FormData) {
  const u = await requireUser();
  const content = req(fd, "content", 3000);
  await query(`INSERT INTO posts (user_id, content, tag) VALUES ($1,$2,$3)`, [u.id, content, s(fd, "tag", 40) || null]);
  revalidatePath("/dashboard/network");
}

export async function toggleLike(fd: FormData) {
  const u = await requireUser();
  const postId = id(fd);
  const del = await query(`DELETE FROM post_likes WHERE post_id=$1 AND user_id=$2 RETURNING post_id`, [postId, u.id]);
  if (!del.length) await query(`INSERT INTO post_likes (post_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [postId, u.id]);
  revalidatePath("/dashboard/network");
}

export async function deletePost(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM posts WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/network");
}

export async function toggleFollow(fd: FormData) {
  const u = await requireUser();
  const target = req(fd, "userId", 64);
  if (target === u.id) return;
  const del = await query(`DELETE FROM follows WHERE follower_id=$1 AND following_id=$2 RETURNING 1`, [u.id, target]);
  if (!del.length) {
    await query(
      `INSERT INTO follows (follower_id, following_id) SELECT $1, id FROM "user" WHERE id=$2 ON CONFLICT DO NOTHING`,
      [u.id, target],
    );
  }
  revalidatePath("/dashboard/network");
  revalidatePath("/dashboard");
}

export async function sendMessage(fd: FormData) {
  const u = await requireUser();
  const to = req(fd, "to", 64);
  const body = req(fd, "body", 4000);
  const exists = await queryOne(`SELECT 1 FROM "user" WHERE id=$1`, [to]);
  if (!exists || to === u.id) throw new Error("Recipient not found");
  await query(`INSERT INTO messages (sender_id, receiver_id, body) VALUES ($1,$2,$3)`, [u.id, to, body]);
  revalidatePath("/dashboard/network");
}

// ───────── Jobs ─────────
export async function postJob(fd: FormData) {
  const u = await requireUser();
  await query(
    `INSERT INTO jobs (posted_by, title, category, subject, school_name, country, city, board, salary, accommodation, experience_min, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [u.id, req(fd, "title", 120), req(fd, "category", 30), s(fd, "subject", 60) || null, req(fd, "school_name", 120),
     req(fd, "country", 60), s(fd, "city", 60) || null, s(fd, "board", 40) || null, s(fd, "salary", 80) || null,
     fd.get("accommodation") === "on", Math.max(0, n(fd, "experience_min")), req(fd, "description", 3000)],
  );
  revalidatePath("/dashboard/jobs");
  redirect("/dashboard/jobs?tab=posted");
}

export async function applyJob(fd: FormData) {
  const u = await requireUser();
  await query(
    `INSERT INTO job_applications (job_id, user_id, cover_note) VALUES ($1,$2,$3) ON CONFLICT (job_id, user_id) DO NOTHING`,
    [id(fd), u.id, s(fd, "cover_note", 2000) || null],
  );
  revalidatePath("/dashboard/jobs");
}

export async function setApplicationStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["submitted", "shortlisted", "rejected", "hired"].includes(status)) throw new Error("Bad status");
  await query(
    `UPDATE job_applications a SET status=$1 FROM jobs j WHERE a.id=$2 AND a.job_id=j.id AND j.posted_by=$3`,
    [status, id(fd), u.id],
  );
  revalidatePath("/dashboard/jobs");
}

// ───────── Vendors ─────────
export async function addListing(fd: FormData) {
  const u = await requireUser();
  await query(
    `INSERT INTO vendor_listings (user_id, company, category, title, description, price_range, country, rating)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL)`,
    [u.id, req(fd, "company", 120), req(fd, "category", 60), req(fd, "title", 140), req(fd, "description", 2000),
     s(fd, "price_range", 80) || null, s(fd, "country", 60) || null],
  );
  revalidatePath("/dashboard/vendors");
  redirect("/dashboard/vendors?tab=mine");
}

/** Generic enquiry: quote | tour | abroad | partnership */
export async function createEnquiry(fd: FormData) {
  const u = await requireUser();
  const type = req(fd, "item_type", 20);
  if (!["quote", "tour", "abroad", "partnership"].includes(type)) throw new Error("Bad type");
  const meta: Record<string, string> = {};
  for (const k of ["students", "month", "student_name", "grade", "program", "budget", "quantity"]) {
    const v = s(fd, k, 120);
    if (v) meta[k] = v;
  }
  await query(`INSERT INTO enquiries (user_id, item_type, item_id, details, meta) VALUES ($1,$2,$3,$4,$5)`,
    [u.id, type, id(fd, "item_id"), s(fd, "details", 3000) || null, JSON.stringify(meta)]);
  const path = { quote: "vendors", tour: "tours", abroad: "abroad", partnership: "partnerships" }[type];
  revalidatePath(`/dashboard/${path}`);
}

// ───────── Enrolments: training | exam | event ─────────
export async function toggleEnrollment(fd: FormData) {
  const u = await requireUser();
  const type = req(fd, "item_type", 20);
  if (!["training", "exam", "event"].includes(type)) throw new Error("Bad type");
  const itemId = id(fd, "item_id");
  const del = await query(`DELETE FROM enrollments WHERE user_id=$1 AND item_type=$2 AND item_id=$3 RETURNING 1`, [u.id, type, itemId]);
  if (!del.length) await query(`INSERT INTO enrollments (user_id, item_type, item_id) VALUES ($1,$2,$3)`, [u.id, type, itemId]);
  const path = { training: "training", exam: "exams", event: "events" }[type];
  revalidatePath(`/dashboard/${path}`);
  revalidatePath("/dashboard");
}

// ───────── Partnerships & events ─────────
export async function postPartnership(fd: FormData) {
  const u = await requireUser();
  await query(`INSERT INTO partnerships (user_id, school_name, country, kind, grades, description) VALUES ($1,$2,$3,$4,$5,$6)`,
    [u.id, req(fd, "school_name", 120), req(fd, "country", 60), req(fd, "kind", 40), s(fd, "grades", 20) || null, req(fd, "description", 2000)]);
  revalidatePath("/dashboard/partnerships");
}

export async function hostEvent(fd: FormData) {
  const u = await requireUser();
  const when = new Date(req(fd, "starts_at", 30));
  if (Number.isNaN(when.getTime())) throw new Error("Invalid date");
  await query(`INSERT INTO events (user_id, title, kind, starts_at, location, organizer, description) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [u.id, req(fd, "title", 140), req(fd, "kind", 20), when, req(fd, "location", 120), req(fd, "organizer", 120), req(fd, "description", 2000)]);
  revalidatePath("/dashboard/events");
}

// ───────── School ERP (every query is scoped to owner_id) ─────────
export async function erpAddStudent(fd: FormData) {
  const u = await requireUser();
  const status = s(fd, "admission_status", 20) === "applied" ? "applied" : "enrolled";
  await query(
    `INSERT INTO erp_students (owner_id, name, grade, section, guardian, phone, admission_status, fee_total, fee_paid, transport_route)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u.id, req(fd, "name", 120), req(fd, "grade", 20), s(fd, "section", 10) || null, s(fd, "guardian", 120) || null,
     s(fd, "phone", 30) || null, status, Math.max(0, n(fd, "fee_total")), Math.max(0, n(fd, "fee_paid")), s(fd, "transport_route", 80) || null],
  );
  revalidatePath("/dashboard/erp");
}

export async function erpSetAdmission(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["applied", "enrolled", "withdrawn"].includes(status)) throw new Error("Bad status");
  await query(`UPDATE erp_students SET admission_status=$1 WHERE id=$2 AND owner_id=$3`, [status, id(fd), u.id]);
  revalidatePath("/dashboard/erp");
}

export async function erpRecordPayment(fd: FormData) {
  const u = await requireUser();
  const amount = n(fd, "amount");
  if (amount <= 0) throw new Error("Amount must be positive");
  await query(`UPDATE erp_students SET fee_paid = LEAST(fee_total, fee_paid + $1) WHERE id=$2 AND owner_id=$3`, [amount, id(fd), u.id]);
  revalidatePath("/dashboard/erp");
}

export async function erpSaveAttendance(fd: FormData) {
  const u = await requireUser();
  const day = req(fd, "day", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Bad date");
  const students = await query<{ id: number }>(`SELECT id FROM erp_students WHERE owner_id=$1 AND admission_status='enrolled'`, [u.id]);
  for (const st of students) {
    const status = s(fd, `att_${st.id}`, 10);
    if (!["present", "absent", "late"].includes(status)) continue;
    await query(
      `INSERT INTO erp_attendance (student_id, day, status) VALUES ($1,$2,$3)
       ON CONFLICT (student_id, day) DO UPDATE SET status=EXCLUDED.status`,
      [st.id, day, status],
    );
  }
  revalidatePath("/dashboard/erp");
}

export async function erpAddStaff(fd: FormData) {
  const u = await requireUser();
  await query(`INSERT INTO erp_staff (owner_id, name, role, department, salary, phone, joined_on) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [u.id, req(fd, "name", 120), req(fd, "role", 60), s(fd, "department", 60) || null, Math.max(0, n(fd, "salary")),
     s(fd, "phone", 30) || null, s(fd, "joined_on", 10) || todayISO()]);
  revalidatePath("/dashboard/erp");
}

export async function erpAddRoute(fd: FormData) {
  const u = await requireUser();
  await query(`INSERT INTO erp_routes (owner_id, name, vehicle, driver, stops) VALUES ($1,$2,$3,$4,$5)`,
    [u.id, req(fd, "name", 80), s(fd, "vehicle", 60) || null, s(fd, "driver", 80) || null, s(fd, "stops", 500) || null]);
  revalidatePath("/dashboard/erp");
}

export async function erpDelete(fd: FormData) {
  const u = await requireUser();
  const table = { student: "erp_students", staff: "erp_staff", route: "erp_routes" }[s(fd, "kind", 10)];
  if (!table) throw new Error("Bad kind");
  await query(`DELETE FROM ${table} WHERE id=$1 AND owner_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/erp");
}
