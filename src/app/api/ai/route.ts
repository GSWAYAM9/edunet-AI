import { NextResponse } from "next/server";
import type { Content } from "@google/genai";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";
import { runTool, toolDeclarations } from "@/lib/ai-tools";
import { query, queryOne } from "@/lib/db";
import { TZ } from "@/lib/time";

const today = () => new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  channel: z.enum(["assistant", "teacher"]),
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

function assistantPrompt(u: Record<string, unknown>) {
  return `You are the Principals Connect AI Assistant — an expert operations partner for school leaders on a global education network built by Nilaa AI and Go4Guru.

Today is ${today()}. Use this for dates and academic years in anything you write.

The signed-in member:
- Name: ${u.name}
- Role: ${u.role ?? "principal"}; Designation: ${u.designation ?? "-"}
- Organisation: ${u.organization ?? "-"} (${u.board ?? "board not given"}, ${u.schoolType ?? ""})
- Location: ${[u.city, u.country].filter(Boolean).join(", ") || "-"}
- Students: ${u.studentStrength ?? "-"}

How to work:
1. When a request can be matched to people, jobs, vendors, schools, exams, tours, trainings, universities or events, ALWAYS call the search tools first and base your answer on what they return. Try a broader search if the first returns nothing.
2. Present matches as a short markdown list or table with the key facts (name, location, price/salary, why it fits). Mention the platform module where they can act (e.g. "Apply from Job Portal", "Request a quote in Vendor Marketplace").
3. If nothing on the platform matches, say so plainly, then give practical general guidance. Never invent platform listings or members.
4. For documents (evaluation reports, circulars, policies, plans), write a complete, ready-to-use draft with headings. Use get_my_school_stats when school data helps.
5. For comparisons, use a markdown table and end with a clear recommendation.
6. Use markdown only, never HTML tags. Be concise, warm and decisive. Use the member's local context (currency, board) where relevant.
7. For any vacancy request, call BOTH search_jobs (vacancies posted on this platform) and search_global_jobs (live vacancies worldwide). Show platform vacancies first ("Apply from the Global Job Portal"), then "Live vacancies worldwide" with each job's link written as a markdown link [View & apply](url). Never invent vacancies or links.
8. Refer to platform sections only by these exact names: ${u.role === "teacher" ? "AI Assistant, Principals Network, Global Job Portal, MyTuty, Training, Competitive Exams, Abroad Studies, Education Events" : "AI Assistant, Principals Network, Global Job Portal, Vendor Marketplace, School ERP, Academic Planner, Competitive Exams, Educational Tours, Abroad Studies, School Partnerships, Education Events"}. Never show database IDs.
9. If the member asks to organise something (a tour, an exam registration, a partnership), show the matching listings and tell them which button to use in that section (e.g. "Plan this tour" in Educational Tours).`;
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
  if (channel === "teacher" && !isTeacher) return NextResponse.json({ error: "MyTuty is available to teachers." }, { status: 403 });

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

  const toolsUsed: string[] = [];
  try {
    const config =
      channel === "assistant"
        ? {
            // Teacher Development isn't part of the principal / school / vendor dashboards.
            systemInstruction: isTeacher ? assistantPrompt(user) : assistantPrompt(user).replace("tours, trainings, universities", "tours, universities"),
            tools: [{ functionDeclarations: isTeacher ? toolDeclarations : toolDeclarations.filter((t) => t.name !== "search_trainings") }],
          }
        : { systemInstruction: teacherPrompt(teacher) };

    let reply = "";
    // Stay inside Vercel's 60s function limit: one overall deadline for all rounds.
    const deadline = Date.now() + 50_000;
    for (let round = 0; round < 6; round++) {
      const remaining = deadline - Date.now();
      if (remaining < 3_000) throw Object.assign(new Error("AI_TIMEOUT"), { name: "TimeoutError" });
      const res = await generateWithRetry(
        () =>
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: { ...config, abortSignal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())) },
          }),
        deadline,
      );
      const calls = res.functionCalls ?? [];
      if (!calls.length) {
        reply = res.text ?? "";
        break;
      }
      // Keep the model turn exactly as returned (preserves thought signatures).
      const modelContent = res.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);
      const parts = [];
      for (const call of calls) {
        const name = call.name ?? "";
        toolsUsed.push(name);
        let result: unknown;
        try {
          result = await runTool(name, (call.args ?? {}) as Record<string, unknown>, user.id);
        } catch (err) {
          result = { error: (err as Error).message };
        }
        parts.push({ functionResponse: { id: call.id, name, response: { result } } });
      }
      contents.push({ role: "user", parts });
    }

    if (!reply) reply = "I couldn't complete that request. Please try rephrasing it.";
    await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,$2,'model',$3)`, [user.id, channel, reply]);
    return NextResponse.json({ reply, toolsUsed: [...new Set(toolsUsed)] });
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
