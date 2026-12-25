import { NextResponse } from "next/server";
import type { Content } from "@google/genai";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";
import { query, queryOne } from "@/lib/db";
import { TZ } from "@/lib/time";

const today = () => new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  channel: z.literal("teacher"),
  messages: z
    .array(z.object({ role: z.enum(["user", "model"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(40),
  teacher: z
    .object({ curriculum: z.string().max(60), grade: z.string().max(30), subject: z.string().max(60) })
    .partial()
    .optional(),
});

const PER_MINUTE = 15;

/** Retries Gemini when it is rate-limited or briefly overloaded, without passing the overall deadline. */
async function generateWithRetry<T>(call: () => Promise<T>, deadline: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status === 429 || status === 500 || status === 503;
      const wait = 1_500 * 2 ** attempt + Math.random() * 500;
      if (!retryable || attempt >= 3 || Date.now() + wait > deadline - 5_000) throw err;
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

function teacherPrompt(t?: { curriculum?: string; grade?: string; subject?: string }) {
  return `You are "AI Teacher" by Nilaa AI — a patient, exam-savvy tutor covering NCERT/CBSE, ICSE, state boards, IB, IGCSE/Cambridge, and NEET and IIT-JEE preparation.
Today is ${today()}.
Current context: curriculum ${t?.curriculum || "CBSE / NCERT"}, grade ${t?.grade || "not specified"}, subject ${t?.subject || "any"}.

Teaching style:
- Explain step by step from first principles, then build to exam level.
- Use markdown: headings and numbered steps. Write maths with LaTeX between $...$ (inline) or $$...$$ (display), e.g. $v = u + at$.
- For numericals show the given data, formula, substitution, and final answer with units.
- For NEET/JEE, add common traps and a quick-revision summary.
- When asked for practice, give questions with answers under an "Answers" heading at the end.
- Never use HTML tags; markdown only.
- Stay accurate to the syllabus named; if unsure about a syllabus detail, say so.`;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const user = session.user as Record<string, unknown> & { id: string };

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { channel, messages, teacher } = parsed.data;
  const isTeacher = (user as { role?: string | null }).role === "teacher";
  if (!isTeacher) return NextResponse.json({ error: "MyTuty is available to teachers." }, { status: 403 });

  const recent = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM ai_messages WHERE user_id=$1 AND role='user' AND created_at > now() - interval '1 minute'`,
    [user.id],
  );
  if ((recent?.n ?? 0) >= PER_MINUTE) {
    return NextResponse.json({ error: "You're sending messages quickly — please wait a minute." }, { status: 429 });
  }

  let ai;
  try {
    ai = gemini();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  const contents: Content[] = messages.map((m) => ({ role: m.role, parts: [{ text: m.content }] }));
  const latest = messages[messages.length - 1];
  await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,$2,'user',$3)`, [user.id, channel, latest.content]);

  try {
    // Stay inside Vercel's 60s function limit.
    const deadline = Date.now() + 50_000;
    const res = await generateWithRetry(
      () =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: { systemInstruction: teacherPrompt(teacher), abortSignal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())) },
        }),
      deadline,
    );
    let reply = res.text ?? "";
    if (!reply) reply = "I couldn't complete that request. Please try rephrasing it.";
    await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,$2,'model',$3)`, [user.id, channel, reply]);
    return NextResponse.json({ reply });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const msg = (err as Error).message || "";
    console.error("Gemini error", status, msg.slice(0, 500));
    const timedOut = (err as Error).name === "TimeoutError" || (err as Error).name === "AbortError" || /AI_TIMEOUT|aborted/i.test(msg);
    const friendly = timedOut
      ? "The AI took too long to respond. Please try again, or ask a shorter question."
      : status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)
        ? "The AI is handling a lot of requests right now. Please wait a minute and try again."
        : status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
          ? "The Gemini API key is missing or invalid. Check GEMINI_API_KEY."
          : status === 404
            ? `The Gemini model "${GEMINI_MODEL}" is unavailable. Set GEMINI_MODEL to a model your key can use.`
            : "The AI service is temporarily unavailable. Please try again.";
    return NextResponse.json({ error: friendly, code: status ?? null }, { status: 502 });
  }
}
