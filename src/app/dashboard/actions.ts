"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { todayISO } from "@/lib/time";
import { moderate } from "@/lib/moderation";
import { notify, notifyMany } from "@/lib/notify";
import { candidatesForJob, vendorsForRequirement, marketingTargets, vendorCategories } from "@/lib/matching";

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
/** Where to send the member back to (only paths inside the dashboard). */
function back(fd: FormData, fallback: string) {
  const b = s(fd, "back", 200);
  return b.startsWith("/dashboard") ? b : fallback;
}
const withMsg = (path: string, key: "ok" | "error", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

/** Content Moderation AI gate: blocked content goes back with a message; flagged content is held for review. */
async function screen(text: string, context: string, userId: string, backTo: string) {
  const v = await moderate(text, context, userId);
  if (v.status === "blocked") redirect(withMsg(backTo, "error", `This can't be posted: ${v.reason}. Please edit it and try again.`));
  return { moderation: v.status === "flagged" ? "flagged" : "ok", reason: v.reason };
}
const reviewNote = (m: { moderation: string }) => (m.moderation === "flagged" ? " It's being reviewed before others can see it." : "");

// ───────── Network ─────────
export async function createPost(fd: FormData) {
  const u = await requireUser();
  const content = req(fd, "content", 3000);
  const to = back(fd, "/dashboard/network");
  const m = await screen(content, "network post", u.id, to);
  await query(`INSERT INTO posts (user_id, content, tag, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5)`, [u.id, content, s(fd, "tag", 40) || null, m.moderation, m.reason]);
  revalidatePath("/dashboard/network");
  if (m.moderation === "flagged") redirect(withMsg(to, "ok", `Posted.${reviewNote(m)}`));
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
    const added = await query(
      `INSERT INTO follows (follower_id, following_id) SELECT $1, id FROM "user" WHERE id=$2 ON CONFLICT DO NOTHING RETURNING 1`,
      [u.id, target],
    );
    if (added.length) await notify(target, "follow", `${u.name} started following you`, u.organization ?? null, "/dashboard/connections?tab=followers");
  }
  revalidatePath("/dashboard/network");
  revalidatePath("/dashboard/connections");
  revalidatePath("/dashboard");
}

export async function sendMessage(fd: FormData) {
  const u = await requireUser();
  const to = req(fd, "to", 64);
  const body = req(fd, "body", 4000);
  const exists = await queryOne(`SELECT 1 FROM "user" WHERE id=$1`, [to]);
  if (!exists || to === u.id) throw new Error("Recipient not found");
  const thread = `/dashboard/network?tab=messages&with=${to}`;
  // Spam control: first messages to people who don't follow you are screened.
  const known = await queryOne(`SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2`, [to, u.id]);
  const recent = await queryOne<{ n: number }>(`SELECT count(DISTINCT receiver_id)::int AS n FROM messages WHERE sender_id=$1 AND created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= 25) redirect(withMsg(thread, "error", "You've messaged a lot of people in the last hour. Please try again later."));
  if (!known) {
    const m = await screen(body, "private message to someone who doesn't know the sender", u.id, thread);
    if (m.moderation === "flagged") redirect(withMsg(thread, "error", `Message not sent: ${m.reason}.`));
  }
  await query(`INSERT INTO messages (sender_id, receiver_id, body) VALUES ($1,$2,$3)`, [u.id, to, body]);
  const unreadFromMe = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM messages WHERE sender_id=$1 AND receiver_id=$2 AND NOT read`, [u.id, to]);
  if ((unreadFromMe?.n ?? 0) <= 1) await notify(to, "message", `New message from ${u.name}`, body.slice(0, 120), `/dashboard/network?tab=messages&with=${u.id}`);
  revalidatePath("/dashboard/network");
}

// ───────── Jobs ─────────
export async function postJob(fd: FormData) {
  const u = await requireUser();
  const to = back(fd, "/dashboard/jobs/post");
  const title = req(fd, "title", 120);
  const description = req(fd, "description", 3000);
  const m = await screen(`${title}\n${description}\n${s(fd, "salary", 80)}`, "job vacancy", u.id, to);
  const [job] = await query<{ id: number }>(
    `INSERT INTO jobs (posted_by, title, category, subject, school_name, country, city, board, salary, accommodation, experience_min, description, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [u.id, title, req(fd, "category", 30), s(fd, "subject", 60) || null, req(fd, "school_name", 120),
     req(fd, "country", 60), s(fd, "city", 60) || null, s(fd, "board", 40) || null, s(fd, "salary", 80) || null,
     fd.get("accommodation") === "on", Math.max(0, n(fd, "experience_min")), description, m.moderation, m.reason],
  );
  // Job Matching AI: tell well-matched members about the new vacancy.
  if (m.moderation === "ok") {
    const full = await queryOne<Parameters<typeof candidatesForJob>[0]>(`SELECT * FROM jobs WHERE id=$1`, [job.id]);
    if (full) {
      const matches = await candidatesForJob(full, 50);
      await notifyMany(matches.filter((c) => c.score >= 55).map((c) => c.id), "job_match",
        `New vacancy that matches you: ${title}`, `${full.school_name} · ${[full.city, full.country].filter(Boolean).join(", ")}`, "/dashboard/jobs/matches");
    }
  }
  revalidatePath("/dashboard/jobs");
  redirect(withMsg("/dashboard/jobs?tab=posted", "ok", `Vacancy published.${reviewNote(m)}`));
}

export async function applyJob(fd: FormData) {
  const u = await requireUser();
  const jobId = id(fd);
  const added = await query(
    `INSERT INTO job_applications (job_id, user_id, cover_note) VALUES ($1,$2,$3) ON CONFLICT (job_id, user_id) DO NOTHING RETURNING 1`,
    [jobId, u.id, s(fd, "cover_note", 2000) || null],
  );
  const job = await queryOne<{ posted_by: string | null; title: string }>(`SELECT posted_by, title FROM jobs WHERE id=$1`, [jobId]);
  if (added.length && job?.posted_by) await notify(job.posted_by, "application", `New application: ${job.title}`, `${u.name}${u.designation ? ` · ${u.designation}` : ""}`, "/dashboard/jobs?tab=posted");
  revalidatePath("/dashboard/jobs");
  revalidatePath("/dashboard/jobs/matches");
}

export async function setApplicationStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["submitted", "shortlisted", "rejected", "hired"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ user_id: string; title: string; school_name: string }>(
    `UPDATE job_applications a SET status=$1 FROM jobs j WHERE a.id=$2 AND a.job_id=j.id AND j.posted_by=$3 RETURNING a.user_id, j.title, j.school_name`,
    [status, id(fd), u.id],
  );
  if (rows[0] && status !== "submitted") {
    await notify(rows[0].user_id, "application_status", `Application ${status}: ${rows[0].title}`, rows[0].school_name, "/dashboard/jobs?tab=applied");
  }
  revalidatePath("/dashboard/jobs");
}

// ───────── Vendors ─────────
export async function addListing(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendors?tab=mine";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}`, "vendor product listing", u.id, to);
  await query(
    `INSERT INTO vendor_listings (user_id, company, category, title, description, price_range, country, rating, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9)`,
    [u.id, req(fd, "company", 120), req(fd, "category", 60), title, description,
     s(fd, "price_range", 80) || null, s(fd, "country", 60) || null, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Listing published.${reviewNote(m)}`));
}

export async function deleteListing(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM vendor_listings WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendors");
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
  const itemId = id(fd, "item_id");
  await query(`INSERT INTO enquiries (user_id, item_type, item_id, details, meta) VALUES ($1,$2,$3,$4,$5)`,
    [u.id, type, itemId, s(fd, "details", 3000) || null, JSON.stringify(meta)]);
  if (type === "quote") {
    const l = await queryOne<{ user_id: string | null; title: string }>(`SELECT user_id, title FROM vendor_listings WHERE id=$1`, [itemId]);
    if (l?.user_id) await notify(l.user_id, "quotation", `Quotation request: ${l.title}`, `${u.name}${u.organization ? ` · ${u.organization}` : ""}`, "/dashboard/vendors?tab=mine");
  }
  if (type === "partnership") {
    const p = await queryOne<{ user_id: string | null; school_name: string }>(`SELECT user_id, school_name FROM partnerships WHERE id=$1`, [itemId]);
    if (p?.user_id) await notify(p.user_id, "message", `Partnership interest from ${u.organization ?? u.name}`, s(fd, "details", 120), "/dashboard/partnerships");
  }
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
  if (!del.length) {
    await query(`INSERT INTO enrollments (user_id, item_type, item_id) VALUES ($1,$2,$3)`, [u.id, type, itemId]);
    if (type === "event") {
      const e = await queryOne<{ user_id: string | null; title: string }>(`SELECT user_id, title FROM events WHERE id=$1`, [itemId]);
      if (e?.user_id && e.user_id !== u.id) await notify(e.user_id, "event_rsvp", `${u.name} is going to ${e.title}`, u.organization ?? null, "/dashboard/events");
    }
  }
  const path = { training: "training", exam: "exams", event: "events" }[type];
  revalidatePath(`/dashboard/${path}`);
  revalidatePath("/dashboard");
}

// ───────── Partnerships & events ─────────
export async function postPartnership(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/partnerships";
  const description = req(fd, "description", 2000);
  const m = await screen(description, "school partnership post", u.id, to);
  await query(`INSERT INTO partnerships (user_id, school_name, country, kind, grades, description, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [u.id, req(fd, "school_name", 120), req(fd, "country", 60), req(fd, "kind", 40), s(fd, "grades", 20) || null, description, m.moderation, m.reason]);
  revalidatePath("/dashboard/partnerships");
  if (m.moderation === "flagged") redirect(withMsg(to, "ok", `Posted.${reviewNote(m)}`));
}

export async function hostEvent(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/events";
  const when = new Date(req(fd, "starts_at", 30));
  if (Number.isNaN(when.getTime())) redirect(withMsg(to, "error", "Please choose a valid date and time."));
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}`, "event listing", u.id, to);
  await query(`INSERT INTO events (user_id, title, kind, starts_at, location, organizer, description, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [u.id, title, req(fd, "kind", 20), when, req(fd, "location", 120), req(fd, "organizer", 120), description, m.moderation, m.reason]);
  revalidatePath("/dashboard/events");
  redirect(withMsg(to, "ok", `Event published.${reviewNote(m)}`));
}

// ───────── School requirements & quotations (Vendor Matching AI) ─────────
export async function postRequirement(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/requirements";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const category = req(fd, "category", 60);
  const m = await screen(`${title}\n${description}`, "school purchase requirement", u.id, to);
  const location = s(fd, "location", 120) || [u.city, u.country].filter(Boolean).join(", ") || null;
  await query(
    `INSERT INTO school_requirements (user_id, title, category, description, quantity, budget, needed_by, location, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u.id, title, category, description, s(fd, "quantity", 60) || null, s(fd, "budget", 80) || null, s(fd, "needed_by", 10) || null, location, m.moderation, m.reason],
  );
  let reached = 0;
  if (m.moderation === "ok") {
    const vendors = await vendorsForRequirement({ title, category, description, location, user_id: u.id }, 25);
    const ids = vendors.map((v) => v.user_id).filter(Boolean) as string[];
    // Vendors whose profile category matches, even without a listing yet.
    const byProfile = await query<{ id: string }>(`SELECT id FROM "user" WHERE role='vendor' AND "vendorCategory"=$1 AND id <> $2 LIMIT 50`, [category, u.id]);
    const all = [...new Set([...ids, ...byProfile.map((r) => r.id)])];
    reached = all.length;
    await notifyMany(all, "requirement_match", `A school needs: ${title}`, `${u.organization ?? u.name}${location ? ` · ${location}` : ""} · ${category}`, "/dashboard/requirements");
  }
  revalidatePath("/dashboard/requirements");
  redirect(withMsg(to, "ok", m.moderation === "flagged" ? `Requirement saved.${reviewNote(m)}` : `Requirement posted. ${reached} matching supplier${reached === 1 ? "" : "s"} notified.`));
}

export async function closeRequirement(fd: FormData) {
  const u = await requireUser();
  await query(`UPDATE school_requirements SET status = CASE WHEN status='open' THEN 'closed' ELSE 'open' END WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/requirements");
}

export async function submitQuote(fd: FormData) {
  const u = await requireUser();
  const reqId = id(fd, "requirement_id");
  const to = "/dashboard/requirements?tab=quotes";
  const r = await queryOne<{ user_id: string; title: string; status: string }>(`SELECT user_id, title, status FROM school_requirements WHERE id=$1 AND moderation='ok'`, [reqId]);
  if (!r || r.status !== "open") redirect(withMsg("/dashboard/requirements", "error", "This requirement is no longer open."));
  if (r.user_id === u.id) redirect(withMsg("/dashboard/requirements", "error", "You can't quote on your own requirement."));
  const message = s(fd, "message", 2000);
  const price = req(fd, "price", 80);
  const m = await screen(`${price}\n${message}`, "vendor quotation to a school", u.id, "/dashboard/requirements");
  if (m.moderation === "flagged") redirect(withMsg("/dashboard/requirements", "error", `Quotation not sent: ${m.reason}.`));
  await query(
    `INSERT INTO requirement_quotes (requirement_id, vendor_id, price, delivery, message) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (requirement_id, vendor_id) DO UPDATE SET price=EXCLUDED.price, delivery=EXCLUDED.delivery, message=EXCLUDED.message, status='submitted', created_at=now()`,
    [reqId, u.id, price, s(fd, "delivery", 120) || null, message || null],
  );
  await notify(r.user_id, "quotation", `New quotation for “${r.title}”`, `${u.organization ?? u.name} · ${price}`, "/dashboard/requirements?tab=mine");
  revalidatePath("/dashboard/requirements");
  redirect(withMsg(to, "ok", "Quotation sent to the school."));
}

export async function setQuoteStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["shortlisted", "accepted", "declined"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ vendor_id: string; title: string }>(
    `UPDATE requirement_quotes q SET status=$1 FROM school_requirements r
     WHERE q.id=$2 AND q.requirement_id=r.id AND r.user_id=$3 RETURNING q.vendor_id, r.title`,
    [status, id(fd), u.id],
  );
  if (rows[0]) await notify(rows[0].vendor_id, "quotation_status", `Your quotation was ${status}: ${rows[0].title}`, u.organization ?? u.name, "/dashboard/requirements?tab=quotes");
  revalidatePath("/dashboard/requirements");
}

// ───────── Vendor offers & free items ─────────
export async function addOffer(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/offers";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}\n${s(fd, "discount", 60)}`, "vendor offer to schools", u.id, to);
  let link = s(fd, "link", 300) || null;
  if (link && !/^https?:\/\//i.test(link)) link = null;
  await query(
    `INSERT INTO vendor_offers (user_id, title, category, description, discount, valid_until, link, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [u.id, title, req(fd, "category", 60), description, s(fd, "discount", 60) || null, s(fd, "valid_until", 10) || null, link, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendor/offers");
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Offer published.${reviewNote(m)}`));
}

export async function deleteOffer(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM vendor_offers WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendor/offers");
}

export async function addFreeItem(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/free";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}`, "free item offered to schools", u.id, to);
  await query(
    `INSERT INTO free_items (user_id, title, category, description, quantity, location, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [u.id, title, req(fd, "category", 60), description, Math.max(1, Math.min(10000, n(fd, "quantity", 1))), s(fd, "location", 120) || null, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendor/free");
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Free item listed.${reviewNote(m)}`));
}

export async function deleteFreeItem(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM free_items WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendor/free");
}

export async function claimFreeItem(fd: FormData) {
  const u = await requireUser();
  const itemId = id(fd);
  const item = await queryOne<{ user_id: string; title: string }>(`SELECT user_id, title FROM free_items WHERE id=$1 AND moderation='ok'`, [itemId]);
  if (!item || item.user_id === u.id) return;
  const added = await query(`INSERT INTO free_item_claims (item_id, user_id, message) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`, [itemId, u.id, s(fd, "message", 500) || null]);
  if (added.length) await notify(item.user_id, "free_item_claim", `${u.organization ?? u.name} requested “${item.title}”`, s(fd, "message", 120), "/dashboard/vendor/free");
  revalidatePath("/dashboard/vendors");
}

export async function setClaimStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["approved", "declined"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ user_id: string; title: string }>(
    `UPDATE free_item_claims c SET status=$1 FROM free_items i WHERE c.id=$2 AND c.item_id=i.id AND i.user_id=$3 RETURNING c.user_id, i.title`,
    [status, id(fd), u.id],
  );
  if (rows[0]) await notify(rows[0].user_id, "free_item_status", `Your request was ${status}: ${rows[0].title}`, u.organization ?? u.name, "/dashboard/vendors?tab=free");
  revalidatePath("/dashboard/vendor/free");
}

// ───────── Marketing AI ─────────
export async function promoteOffer(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/marketing";
  const offerId = id(fd, "offer_id");
  const offer = await queryOne<{ id: number; title: string; discount: string | null; moderation: string }>(`SELECT id, title, discount, moderation FROM vendor_offers WHERE id=$1 AND user_id=$2`, [offerId, u.id]);
  if (!offer) redirect(withMsg(to, "error", "Choose one of your offers."));
  if (offer.moderation !== "ok") redirect(withMsg(to, "error", "This offer is still being reviewed."));
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM vendor_promotions WHERE user_id=$1 AND created_at > now() - interval '24 hours'`, [u.id]);
  if ((recent?.n ?? 0) >= 1) redirect(withMsg(to, "error", "You can promote once every 24 hours, so schools aren't flooded."));
  const cats = await vendorCategories(u.id, u.vendorCategory);
  const targets = await marketingTargets(u.id, cats, 50);
  await notifyMany(targets.map((t) => t.id), "offer", `${u.organization ?? u.name}: ${offer.title}`, offer.discount ?? "New offer for schools", "/dashboard/vendors?tab=offers");
  await query(`INSERT INTO vendor_promotions (user_id, offer_id, reached) VALUES ($1,$2,$3)`, [u.id, offer.id, targets.length]);
  redirect(withMsg(to, "ok", `Offer sent to ${targets.length} matching school${targets.length === 1 ? "" : "s"}.`));
}

// ───────── Notifications ─────────
export async function markNotificationsRead() {
  const u = await requireUser();
  await query(`UPDATE notifications SET read=true WHERE user_id=$1 AND NOT read`, [u.id]);
  revalidatePath("/dashboard", "layout");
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
