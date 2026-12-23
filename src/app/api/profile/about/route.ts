import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query } from "@/lib/db";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";

export const maxDuration = 30;
const hits = new Map<string, number[]>();

/** Writes a LinkedIn-style "About" description from the member's profile, experience and education. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const u = session.user as typeof session.user & Record<string, unknown>;
  const now = Date.now();
  const recent = (hits.get(u.id) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= 10) return NextResponse.json({ error: "You've written 10 descriptions this hour. Try again later." }, { status: 429 });
  hits.set(u.id, [...recent, now]);
  const b = (await req.json().catch(() => ({}))) as { tone?: string; draft?: string };
  const tone = ["professional", "warm", "concise"].includes(String(b.tone)) ? String(b.tone) : "professional";

  const [exp, edu] = await Promise.all([
    query<{ school: string; role: string; location: string | null; start_year: number | null; end_year: number | null; current: boolean; description: string | null }>(
      `SELECT school, role, location, start_year, end_year, current, description FROM profile_experience WHERE user_id=$1 ORDER BY current DESC, COALESCE(end_year, 9999) DESC, start_year DESC`, [u.id]),
    query<{ institution: string; degree: string | null; field: string | null; end_year: number | null }>(
      `SELECT institution, degree, field, end_year FROM profile_education WHERE user_id=$1 ORDER BY COALESCE(end_year, 9999) DESC`, [u.id]),
  ]);
  const f = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : v == null ? "" : String(v));
  const facts = [
    `Name: ${u.name}`, `Member type: ${f(u.role)}`, `Current position: ${f(u.designation)} at ${f(u.organization)}`,
    `Location: ${[f(u.city), f(u.country)].filter(Boolean).join(", ")}`, `Board / curriculum: ${f(u.board)}`, `School type: ${f(u.schoolType)}`,
    `Students: ${f(u.studentStrength)}`, `Years of experience: ${f(u.experienceYears)}`, `Interests on the network: ${f(u.interests)}`,
    `Experience: ${exp.map((e) => `${e.role}, ${e.school}${e.location ? ` (${e.location})` : ""}, ${e.start_year ?? "?"}–${e.current ? "present" : e.end_year ?? "?"}${e.description ? `: ${e.description.slice(0, 200)}` : ""}`).join(" | ") || "not added"}`,
    `Education: ${edu.map((e) => [e.degree, e.field, e.institution, e.end_year].filter(Boolean).join(", ")).join(" | ") || "not added"}`,
    `Their own notes: ${f(b.draft) || f(u.bio) || "none"}`,
  ].join("\n");

  try {
    const res = await gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: `Write the "About" section of a professional networking profile for an education professional.
Facts (use only these; never invent awards, numbers, results, schools or degrees):
${facts}

Rules: first person, ${tone} tone, 70–110 words, 2 short paragraphs, plain text (no markdown, emojis, hashtags or headings).
Open with who they are and their current role, then their leadership/teaching focus and experience, then what they want to connect about on the network.
For that last part, pick at most three of their interests that suit their role and describe them in natural words (e.g. "school partnerships and teacher development"); never list platform modules or menu names.`,
      config: { abortSignal: AbortSignal.timeout(25_000), temperature: 0.6, maxOutputTokens: 600 },
    });
    const text = (res.text ?? "").replace(/<[^>]+>/g, "").replace(/[*#]+/g, "").trim().slice(0, 1500);
    if (!text) throw new Error("empty");
    return NextResponse.json({ text });
  } catch (e) {
    const status = (e as { status?: number }).status;
    console.error("about generation failed", status, e instanceof Error ? e.message.slice(0, 200) : e);
    return NextResponse.json({ error: status === 429 ? "The AI is at its usage limit. Please try again in a minute." : "The AI couldn't write the description just now. Please try again." }, { status: 502 });
  }
}
