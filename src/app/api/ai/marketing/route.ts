import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";
import { vendorCategories } from "@/lib/matching";

export const maxDuration = 30;
const hits = new Map<string, number[]>();

/** Marketing AI: writes outreach copy that helps a vendor reach institutional (school) buyers. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const u = session.user as typeof session.user & { role?: string; organization?: string; vendorCategory?: string; bio?: string };
  if (u.role !== "vendor") return NextResponse.json({ error: "Only vendors can use the Marketing AI." }, { status: 403 });
  const now = Date.now();
  const recent = (hits.get(u.id) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= 10) return NextResponse.json({ error: "You've generated 10 pitches this hour. Try again later." }, { status: 429 });
  hits.set(u.id, [...recent, now]);

  const body = (await req.json().catch(() => ({}))) as { offerId?: number; goal?: string };
  const offer = body.offerId
    ? await queryOne<{ title: string; description: string; discount: string | null; category: string }>(`SELECT title, description, discount, category FROM vendor_offers WHERE id=$1 AND user_id=$2`, [body.offerId, u.id])
    : null;
  const products = await query<{ title: string; description: string; price_range: string | null }>(`SELECT title, description, price_range FROM vendor_listings WHERE user_id=$1 LIMIT 8`, [u.id]);
  const cats = await vendorCategories(u.id, u.vendorCategory);
  const demand = await query<{ title: string; category: string }>(
    `SELECT title, category FROM school_requirements WHERE status='open' AND moderation='ok' AND category = ANY($1::text[]) ORDER BY created_at DESC LIMIT 8`, [cats]);
  if (!offer && !products.length) return NextResponse.json({ error: "Add a product or an offer first, so the AI knows what you sell." }, { status: 400 });

  const prompt = `You are a B2B education marketing expert. Write outreach for a vendor selling to school principals.
Company: ${u.organization ?? u.name}. Categories: ${cats.join(", ") || "n/a"}. About: ${(u.bio ?? "").slice(0, 400)}
Products: ${products.map((p) => `${p.title}${p.price_range ? ` (${p.price_range})` : ""}: ${p.description.slice(0, 200)}`).join(" | ") || "n/a"}
${offer ? `Offer to promote: ${offer.title}${offer.discount ? ` – ${offer.discount}` : ""}: ${offer.description.slice(0, 400)}` : ""}
What schools on the network are currently asking for: ${demand.map((d) => d.title).join("; ") || "no open requests yet"}
Goal: ${(body.goal ?? "book a demo").slice(0, 200)}

Return markdown with exactly these sections:
### Message to principals
(a short, warm, professional message under 120 words, no hype, no fake statistics, no invented claims, ends with one clear call to action)
### Subject line options
(3 bullets)
### Who to target
(3 bullets: which kinds of schools and why, grounded in the information above)
### Tips
(3 short bullets for reaching institutional buyers: timing in the school year, decision makers, proof they ask for)`;

  try {
    const res = await Promise.race([
      gemini().models.generateContent({ model: GEMINI_MODEL, contents: prompt }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 25_000)),
    ]);
    const text = (res.text ?? "").replace(/<[^>]+>/g, "").trim();
    if (!text) throw new Error("empty");
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "The Marketing AI couldn't respond just now. Please try again." }, { status: 502 });
  }
}
