import "server-only";
import { gemini, GEMINI_MODEL } from "./gemini";
import { query, queryOne } from "./db";

/**
 * Content Moderation AI.
 * Fast rule checks first (links, repeated text, shouting, contact-farming, known scam phrases),
 * then a Gemini check for spam / abuse / scams. If Gemini is unavailable the rules decide (fail-open
 * for normal text, so members are never blocked by an outage).
 */
export type Verdict = { status: "ok" | "flagged" | "blocked"; reason: string | null };

const SCAM = /(guaranteed (income|returns|job)|registration fee|pay (a )?fee to (apply|get)|processing fee|whatsapp me|telegram|crypto|bitcoin|forex|earn \$?\d+ (per|a) (day|hour)|work from home and earn|click (the )?link|lottery|you have won)/i;
const ABUSE = /\b(fuck|shit|bitch|bastard|idiot|stupid|chutiya|madarchod|bhenchod|randi|harami)\b/i;

function rules(text: string): Verdict {
  const t = text.trim();
  const links = (t.match(/https?:\/\/|www\./gi) ?? []).length;
  const phones = (t.match(/(?:\+?\d[\s-]?){10,}/g) ?? []).length;
  const letters = t.replace(/[^a-z]/gi, "");
  const caps = letters.length > 20 ? letters.replace(/[^A-Z]/g, "").length / letters.length : 0;
  const repeated = /(.{4,})\1{3,}/i.test(t);
  if (ABUSE.test(t)) return { status: "blocked", reason: "Abusive language" };
  if (SCAM.test(t)) return { status: "flagged", reason: "Looks like a scam or fee request" };
  if (links >= 4) return { status: "flagged", reason: "Too many links" };
  if (phones >= 3) return { status: "flagged", reason: "Repeated contact numbers" };
  if (repeated) return { status: "flagged", reason: "Repeated text" };
  if (caps > 0.7) return { status: "flagged", reason: "Excessive capitals" };
  return { status: "ok", reason: null };
}

export async function moderate(text: string, context: string, userId?: string): Promise<Verdict> {
  const v = await classify(text, context, userId);
  if (v.status !== "ok" && userId) {
    await query(`INSERT INTO moderation_events (user_id, status, reason, context, excerpt) VALUES ($1,$2,$3,$4,$5)`,
      [userId, v.status, v.reason, context.slice(0, 80), text.slice(0, 300)]).catch(() => {});
  }
  return v;
}

async function classify(text: string, context: string, userId?: string): Promise<Verdict> {
  const r = rules(text);
  if (r.status !== "ok") return r;

  // Brand-new accounts posting links get a closer look.
  if (userId && /https?:\/\//i.test(text)) {
    const u = await queryOne<{ age_h: number }>(`SELECT EXTRACT(EPOCH FROM now() - "createdAt")/3600 AS age_h FROM "user" WHERE id=$1`, [userId]).catch(() => null);
    if (u && Number(u.age_h) < 1) return { status: "flagged", reason: "New account posting links" };
  }

  // Short, plain text (a caption, a name, a greeting) with no links or numbers can't be a scam or spam: no AI check.
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 12 && !/https?:\/\/|www\.|@|\d{6,}/i.test(text)) return { status: "ok", reason: null };

  try {
    const res = await gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: `You moderate a professional network for school principals, teachers and education vendors.
Classify this ${context}. Allowed: normal professional posts, job ads, product listings, offers, questions, opinions.
Not allowed: spam/mass promotion unrelated to education, scams (fees to apply, get-rich schemes), hate, harassment, sexual content, violence, personal attacks, fake or misleading claims.
Be lenient: short captions, names, brand or school names, greetings, announcements and promotion of education products or services are "ok".
Use "review" only when the text likely breaks a rule above, and "block" only for clear hate, harassment, sexual content or scams. When in doubt, answer "ok".

TEXT:
"""${text.slice(0, 3000)}"""`,
      config: {
        abortSignal: AbortSignal.timeout(6000),
        responseMimeType: "application/json",
        responseSchema: {
          type: "object",
          properties: {
            verdict: { type: "string", enum: ["ok", "review", "block"] },
            reason: { type: "string" },
          },
          required: ["verdict", "reason"],
        },
      },
    });
    const j = JSON.parse(res.text ?? "{}") as { verdict?: string; reason?: string };
    if (j.verdict === "block") return { status: "blocked", reason: j.reason?.slice(0, 160) || "Not allowed on this network" };
    if (j.verdict === "review") return { status: "flagged", reason: j.reason?.slice(0, 160) || "Needs review" };
    return { status: "ok", reason: null };
  } catch {
    return r; // AI unavailable → rule result (ok)
  }
}

/** Throws a user-facing error for blocked content; returns the moderation column value otherwise. */
export async function moderateOrThrow(text: string, context: string, userId: string) {
  const v = await moderate(text, context, userId);
  if (v.status === "blocked") throw new Error(`This can't be posted: ${v.reason}. Please edit and try again.`);
  return { moderation: v.status === "flagged" ? "flagged" : "ok", reason: v.reason };
}
