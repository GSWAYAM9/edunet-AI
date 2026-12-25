import "server-only";
import type { FunctionDeclaration } from "@google/genai";
import { query, queryOne } from "./db";
import { moderate } from "./moderation";
import { notify, notifyMany } from "./notify";
import { marketingTargets, vendorCategories } from "./matching";
import { VENDOR_CATEGORIES } from "./modules";

/**
 * Tools for the vendor AI Assistant ("the robot").
 *  - Lookup tools run straight away and only read the vendor's own data or public school requirements.
 *  - Action tools never run on their own: the assistant proposes them, the vendor sees a card with the exact details,
 *    and only a click on "Confirm" runs them (see /api/vendor-assistant/confirm).
 */

export type Vendor = { id: string; name: string; organization?: string | null; vendorCategory?: string | null; country?: string | null };
type Args = Record<string, unknown>;
const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : "");
const S = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });
const t = (description: string) => ({ type: "string", description });
const n = (description: string) => ({ type: "number", description });

export const ACTION_TOOLS = ["submit_quotation", "create_offer", "create_product_listing", "promote_offer"] as const;
export type ActionTool = (typeof ACTION_TOOLS)[number];
export const isAction = (name: string): name is ActionTool => (ACTION_TOOLS as readonly string[]).includes(name);

export const vendorTools = [
  { name: "get_my_business", description: "The vendor's own dashboard: categories, number of products, offers, quotations by status, unread messages and pending free-item requests.", parameters: S({}) },
  { name: "find_school_requirements", description: "Open requirements posted by schools that vendors can quote on. Shows whether this vendor already quoted.", parameters: S({ keyword: t("Words to match in title/description, e.g. 'smart board'"), category: t(`One of: ${VENDOR_CATEGORIES.join(", ")}`), location: t("City or country") }) },
  { name: "get_requirement", description: "Full details of one school requirement by id.", parameters: S({ requirement_id: n("Requirement id") }, ["requirement_id"]) },
  { name: "get_my_quotations", description: "Quotations this vendor has sent and their status (submitted, shortlisted, accepted, declined).", parameters: S({ status: t("Optional status filter") }) },
  { name: "get_my_listings", description: "This vendor's product/service listings in the Vendor Marketplace.", parameters: S({}) },
  { name: "get_my_offers", description: "This vendor's offers to schools, with ids (needed to promote one).", parameters: S({}) },
  { name: "get_schools_to_reach", description: "Schools most likely to buy from this vendor (open requirements in their category, interest in vendors, size).", parameters: S({}) },
  {
    name: "submit_quotation",
    description: "ACTION (needs the vendor's confirmation): send a quotation to a school for one open requirement. Only use a price the vendor gave you.",
    parameters: S({ requirement_id: n("Requirement id"), price: t("Price exactly as the vendor stated, with currency"), delivery: t("Delivery time, e.g. '2 weeks'"), message: t("Short professional message to the school") }, ["requirement_id", "price"]),
  },
  {
    name: "create_offer",
    description: "ACTION (needs confirmation): publish an offer to schools (discount, bundle, free trial).",
    parameters: S({ title: t("Offer title"), category: t(`One of: ${VENDOR_CATEGORIES.join(", ")}`), description: t("What schools get"), discount: t("e.g. '20% off till March'"), valid_until: t("YYYY-MM-DD, optional") }, ["title", "category", "description"]),
  },
  {
    name: "create_product_listing",
    description: "ACTION (needs confirmation): add a product or service to the Vendor Marketplace.",
    parameters: S({ title: t("Product or service name"), category: t(`One of: ${VENDOR_CATEGORIES.join(", ")}`), description: t("Description for schools"), price_range: t("e.g. '₹40,000 – ₹60,000 per classroom'"), country: t("Where you supply") }, ["title", "category", "description"]),
  },
  {
    name: "promote_offer",
    description: "ACTION (needs confirmation): notify matching schools about one of the vendor's offers. Allowed once every 24 hours.",
    parameters: S({ offer_id: n("Id from get_my_offers") }, ["offer_id"]),
  },
] as unknown as FunctionDeclaration[];

// ───────── Lookups ─────────
export async function runLookup(name: string, a: Args, v: Vendor): Promise<unknown> {
  switch (name) {
    case "get_my_business": {
      const cats = await vendorCategories(v.id, v.vendorCategory);
      const c = await queryOne(
        `SELECT (SELECT count(*) FROM vendor_listings WHERE user_id=$1)::int AS products,
                (SELECT count(*) FROM vendor_offers WHERE user_id=$1)::int AS offers,
                (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1 AND status='submitted')::int AS quotes_waiting,
                (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1 AND status='shortlisted')::int AS quotes_shortlisted,
                (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1 AND status='accepted')::int AS quotes_accepted,
                (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1 AND status='declined')::int AS quotes_declined,
                (SELECT count(*) FROM messages WHERE receiver_id=$1 AND NOT read)::int AS unread_messages,
                (SELECT count(*) FROM free_item_claims cl JOIN free_items i ON i.id=cl.item_id WHERE i.user_id=$1 AND cl.status='requested')::int AS free_item_requests`,
        [v.id]);
      return { company: v.organization ?? v.name, categories: cats, ...c };
    }
    case "find_school_requirements": {
      const params: unknown[] = [v.id];
      const where = [`r.status='open'`, `r.moderation='ok'`, `r.user_id <> $1`];
      const cat = str(a.category, 60);
      if (cat) { params.push(`%${cat}%`); where.push(`r.category ILIKE $${params.length}`); }
      const loc = str(a.location, 80);
      if (loc) { params.push(`%${loc}%`); where.push(`(r.location ILIKE $${params.length} OR u.city ILIKE $${params.length} OR u.country ILIKE $${params.length})`); }
      const words = str(a.keyword, 120).split(/[\s,]+/).filter((w) => w.length > 2).slice(0, 5);
      if (words.length) {
        const ors = words.map((w) => { params.push(`%${w}%`); return `(r.title ILIKE $${params.length} OR r.description ILIKE $${params.length})`; });
        where.push(`(${ors.join(" OR ")})`);
      }
      const cats = await vendorCategories(v.id, v.vendorCategory);
      params.push(cats);
      return query(
        `SELECT r.id, r.title, r.category, left(r.description, 300) AS description, r.quantity, r.budget, r.needed_by, r.location,
                u.organization AS school, u.city, u.country, r.created_at::date AS posted,
                EXISTS (SELECT 1 FROM requirement_quotes q WHERE q.requirement_id=r.id AND q.vendor_id=$1) AS already_quoted
         FROM school_requirements r JOIN "user" u ON u.id=r.user_id
         WHERE ${where.join(" AND ")}
         ORDER BY (r.category = ANY($${params.length}::text[])) DESC, r.created_at DESC LIMIT 12`, params);
    }
    case "get_requirement": {
      const r = await queryOne(
        `SELECT r.id, r.title, r.category, r.description, r.quantity, r.budget, r.needed_by, r.location, r.status, u.organization AS school, u.city, u.country,
                EXISTS (SELECT 1 FROM requirement_quotes q WHERE q.requirement_id=r.id AND q.vendor_id=$2) AS already_quoted
         FROM school_requirements r JOIN "user" u ON u.id=r.user_id WHERE r.id=$1 AND r.moderation='ok'`, [Number(a.requirement_id) || 0, v.id]);
      return r ?? { error: "No requirement with that id." };
    }
    case "get_my_quotations": {
      const st = str(a.status, 20);
      return query(
        `SELECT q.id, q.status, q.price, q.delivery, q.created_at::date AS sent, r.id AS requirement_id, r.title AS requirement, u.organization AS school
         FROM requirement_quotes q JOIN school_requirements r ON r.id=q.requirement_id JOIN "user" u ON u.id=r.user_id
         WHERE q.vendor_id=$1 ${st ? "AND q.status=$2" : ""} ORDER BY q.created_at DESC LIMIT 20`, st ? [v.id, st] : [v.id]);
    }
    case "get_my_listings":
      return query(`SELECT id, title, category, left(description, 200) AS description, price_range, country, moderation FROM vendor_listings WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20`, [v.id]);
    case "get_my_offers":
      return query(`SELECT id, title, category, discount, valid_until, moderation FROM vendor_offers WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20`, [v.id]);
    case "get_schools_to_reach": {
      const cats = await vendorCategories(v.id, v.vendorCategory);
      if (!cats.length) return { note: "Add your category in Company Profile or list a product first." };
      const t = await marketingTargets(v.id, cats, 10);
      return t.map((x) => ({ school: x.organization ?? x.name, city: x.city, country: x.country, board: x.board, students: x.studentStrength, why: x.reasons }));
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

// ───────── Actions (run only after the vendor confirms) ─────────
const cat = (v: unknown) => {
  const c = str(v, 60);
  return VENDOR_CATEGORIES.find((x) => x.toLowerCase() === c.toLowerCase()) ?? (c ? "Other" : "");
};

/** Cleans the model's arguments and builds the card the vendor confirms. Returns an error if something required is missing. */
export async function prepareAction(tool: ActionTool, a: Args, v: Vendor): Promise<{ args: Args; title: string; lines: [string, string][] } | { error: string }> {
  if (tool === "submit_quotation") {
    const r = await queryOne<{ id: number; title: string; status: string; user_id: string; school: string | null }>(
      `SELECT r.id, r.title, r.status, r.user_id, u.organization AS school FROM school_requirements r JOIN "user" u ON u.id=r.user_id WHERE r.id=$1 AND r.moderation='ok'`, [Number(a.requirement_id) || 0]);
    if (!r || r.status !== "open") return { error: "That requirement isn't open." };
    if (r.user_id === v.id) return { error: "You can't quote on your own requirement." };
    const price = str(a.price, 80);
    if (!price) return { error: "Ask the vendor for the price before preparing a quotation." };
    const args = { requirement_id: r.id, price, delivery: str(a.delivery, 120), message: str(a.message, 2000) };
    return { args, title: `Send quotation to ${r.school ?? "the school"}`, lines: [["Requirement", r.title], ["Price", price], ["Delivery", args.delivery || "—"], ["Message", args.message || "—"]] };
  }
  if (tool === "create_offer") {
    const args = { title: str(a.title, 140), category: cat(a.category), description: str(a.description, 2000), discount: str(a.discount, 60), valid_until: /^\d{4}-\d{2}-\d{2}$/.test(str(a.valid_until, 10)) ? str(a.valid_until, 10) : "" };
    if (!args.title || !args.category || !args.description) return { error: "An offer needs a title, category and description." };
    return { args, title: "Publish offer to schools", lines: [["Title", args.title], ["Category", args.category], ["Discount", args.discount || "—"], ["Valid until", args.valid_until || "—"], ["Description", args.description]] };
  }
  if (tool === "create_product_listing") {
    const args = { title: str(a.title, 140), category: cat(a.category), description: str(a.description, 2000), price_range: str(a.price_range, 80), country: str(a.country, 60) || v.country || "" };
    if (!args.title || !args.category || !args.description) return { error: "A listing needs a title, category and description." };
    return { args, title: "Add product to Vendor Marketplace", lines: [["Product", args.title], ["Category", args.category], ["Price", args.price_range || "—"], ["Country", args.country || "—"], ["Description", args.description]] };
  }
  // promote_offer
  const o = await queryOne<{ id: number; title: string; moderation: string }>(`SELECT id, title, moderation FROM vendor_offers WHERE id=$1 AND user_id=$2`, [Number(a.offer_id) || 0, v.id]);
  if (!o) return { error: "That isn't one of your offers. Use get_my_offers to find the id." };
  if (o.moderation !== "ok") return { error: "That offer is still being reviewed, so it can't be promoted yet." };
  const cats = await vendorCategories(v.id, v.vendorCategory);
  const reach = (await marketingTargets(v.id, cats, 50)).length;
  return { args: { offer_id: o.id }, title: "Promote offer to matching schools", lines: [["Offer", o.title], ["Schools notified", String(reach)], ["Limit", "Once every 24 hours"]] };
}

/** Runs a confirmed action. Same rules as the forms on the site (moderation, notifications, limits). */
export async function executeAction(tool: ActionTool, a: Args, v: Vendor): Promise<{ ok: boolean; message: string; link?: string }> {
  if (tool === "submit_quotation") {
    const r = await queryOne<{ user_id: string; title: string; status: string }>(`SELECT user_id, title, status FROM school_requirements WHERE id=$1 AND moderation='ok'`, [a.requirement_id]);
    if (!r || r.status !== "open") return { ok: false, message: "This requirement is no longer open." };
    const m = await moderate(`${a.price}\n${a.message ?? ""}`, "vendor quotation to a school", v.id);
    if (m.status !== "ok") return { ok: false, message: `Quotation not sent: ${m.reason}.` };
    await query(
      `INSERT INTO requirement_quotes (requirement_id, vendor_id, price, delivery, message) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (requirement_id, vendor_id) DO UPDATE SET price=EXCLUDED.price, delivery=EXCLUDED.delivery, message=EXCLUDED.message, status='submitted', created_at=now()`,
      [a.requirement_id, v.id, a.price, a.delivery || null, a.message || null]);
    await notify(r.user_id, "quotation", `New quotation for “${r.title}”`, `${v.organization ?? v.name} · ${a.price}`, "/dashboard/requirements?tab=mine");
    return { ok: true, message: `Quotation sent for “${r.title}”.`, link: "/dashboard/requirements?tab=quotes" };
  }
  if (tool === "create_offer") {
    const m = await moderate(`${a.title}\n${a.description}\n${a.discount ?? ""}`, "vendor offer to schools", v.id);
    if (m.status === "blocked") return { ok: false, message: `Offer not published: ${m.reason}.` };
    await query(
      `INSERT INTO vendor_offers (user_id, title, category, description, discount, valid_until, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [v.id, a.title, a.category, a.description, a.discount || null, a.valid_until || null, m.status === "flagged" ? "flagged" : "ok", m.reason]);
    return { ok: true, message: m.status === "flagged" ? "Offer saved. It will be visible after a quick review." : "Offer published.", link: "/dashboard/vendor/offers" };
  }
  if (tool === "create_product_listing") {
    const m = await moderate(`${a.title}\n${a.description}`, "vendor product listing", v.id);
    if (m.status === "blocked") return { ok: false, message: `Listing not published: ${m.reason}.` };
    await query(
      `INSERT INTO vendor_listings (user_id, company, category, title, description, price_range, country, rating, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9)`,
      [v.id, v.organization ?? v.name, a.category, a.title, a.description, a.price_range || null, a.country || null, m.status === "flagged" ? "flagged" : "ok", m.reason]);
    return { ok: true, message: m.status === "flagged" ? "Listing saved. It will be visible after a quick review." : "Product added to the Vendor Marketplace.", link: "/dashboard/vendors?tab=mine" };
  }
  // promote_offer
  const o = await queryOne<{ id: number; title: string; discount: string | null; moderation: string }>(`SELECT id, title, discount, moderation FROM vendor_offers WHERE id=$1 AND user_id=$2`, [a.offer_id, v.id]);
  if (!o || o.moderation !== "ok") return { ok: false, message: "That offer can't be promoted right now." };
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM vendor_promotions WHERE user_id=$1 AND created_at > now() - interval '24 hours'`, [v.id]);
  if ((recent?.n ?? 0) >= 1) return { ok: false, message: "You can promote once every 24 hours, so schools aren't flooded." };
  const cats = await vendorCategories(v.id, v.vendorCategory);
  const targets = await marketingTargets(v.id, cats, 50);
  await notifyMany(targets.map((x) => x.id), "offer", `${v.organization ?? v.name}: ${o.title}`, o.discount ?? "New offer for schools", "/dashboard/vendors?tab=offers");
  await query(`INSERT INTO vendor_promotions (user_id, offer_id, reached) VALUES ($1,$2,$3)`, [v.id, o.id, targets.length]);
  return { ok: true, message: `Offer sent to ${targets.length} matching school${targets.length === 1 ? "" : "s"}.`, link: "/dashboard/vendor/marketing" };
}
