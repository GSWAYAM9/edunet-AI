import { NextResponse } from "next/server";
import type { Content } from "@google/genai";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";
import { query, queryOne } from "@/lib/db";
import { TZ } from "@/lib/time";
import { isAction, prepareAction, runLookup, vendorTools, type Vendor } from "@/lib/vendor-assistant";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "model"]), content: z.string().min(1).max(6000) })).min(1).max(40),
});

function systemPrompt(v: Vendor) {
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
  return `You are the EduConnect Vendor Assistant, a friendly robot that helps an education vendor sell to schools on EduConnect.
Today is ${today}. The vendor: ${v.organization ?? v.name}${v.vendorCategory ? `, category ${v.vendorCategory}` : ""}${v.country ? `, ${v.country}` : ""}.

What you can do:
- Answer any question about using EduConnect as a vendor: Vendor Marketplace (products), School Requirements (quote on what schools need), Offers, Free items for schools, Reach Schools (marketing), Messaging, Notifications, Company Profile.
- Look things up with your tools (requirements, quotations, listings, offers, schools to reach, business summary). Always use tools for facts about the vendor's data; never invent requirements, schools, ids or numbers.
- Do work for the vendor with the ACTION tools: submit_quotation, create_offer, create_product_listing, promote_offer. When you call one, the vendor is shown a card with the details and a Confirm button; nothing happens until they confirm. So: gather what's needed, then call the action — don't ask "shall I?" first. After calling, tell them to check the card and press Confirm.
- Never make up a price, discount or delivery time: ask the vendor if they haven't said it. You may draft professional wording (descriptions, messages) yourself.
- Give practical sales advice: how to write a winning quotation, what schools value, pricing presentation.
Style: concise, warm, decisive. Use markdown lists for several items. Never show database jargon; ids are fine when the vendor needs them. Reply in the vendor's language.`;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const u = session.user as unknown as Vendor & { role?: string | null };
  if (u.role !== "vendor") return NextResponse.json({ error: "The Vendor Assistant is for vendor accounts." }, { status: 403 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { messages } = parsed.data;

  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM ai_messages WHERE user_id=$1 AND role='user' AND created_at > now() - interval '1 minute'`, [u.id]);
  if ((recent?.n ?? 0) >= 12) return NextResponse.json({ error: "You're sending messages quickly — please wait a minute." }, { status: 429 });
  await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,'vendor','user',$2)`, [u.id, messages[messages.length - 1].content]);

  const contents: Content[] = messages.map((m) => ({ role: m.role, parts: [{ text: m.content }] }));
  const actions: { id: string; tool: string; title: string; lines: [string, string][] }[] = [];
  const deadline = Date.now() + 50_000;
  try {
    let reply = "";
    for (let round = 0; round < 6; round++) {
      const res = await gemini().models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: { systemInstruction: systemPrompt(u), tools: [{ functionDeclarations: vendorTools }], abortSignal: AbortSignal.timeout(Math.max(2_000, deadline - Date.now())) },
      });
      const calls = res.functionCalls ?? [];
      if (!calls.length) { reply = res.text ?? ""; break; }
      const modelContent = res.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);
      const parts = [];
      for (const call of calls) {
        const name = call.name ?? "";
        const args = (call.args ?? {}) as Record<string, unknown>;
        let result: unknown;
        try {
          if (isAction(name)) {
            if (actions.length >= 3) result = { error: "Too many actions at once; ask the vendor to confirm the ones shown first." };
            else {
              const prep = await prepareAction(name, args, u);
              if ("error" in prep) result = prep;
              else {
                const id = randomBytes(12).toString("base64url");
                await query(`INSERT INTO assistant_actions (id, user_id, tool, args) VALUES ($1,$2,$3,$4)`, [id, u.id, name, JSON.stringify(prep.args)]);
                actions.push({ id, tool: name, title: prep.title, lines: prep.lines });
                result = { status: "awaiting_confirmation", shown_to_vendor: prep.title };
              }
            }
          } else result = await runLookup(name, args, u);
        } catch (e) {
          result = { error: (e as Error).message };
        }
        parts.push({ functionResponse: { id: call.id, name, response: { result } } });
      }
      contents.push({ role: "user", parts });
      if (Date.now() > deadline - 4_000) break;
    }
    if (!reply) reply = actions.length ? "Please check the details below and press **Confirm**." : "Sorry, I couldn't finish that. Please try asking another way.";
    await query(`INSERT INTO ai_messages (user_id, channel, role, content) VALUES ($1,'vendor','model',$2)`, [u.id, reply]);
    return NextResponse.json({ reply, actions });
  } catch (err) {
    const status = (err as { status?: number }).status;
    const msg = (err as Error).message ?? "";
    console.error("Vendor assistant error", status, msg.slice(0, 400));
    const friendly = /abort|timeout/i.test(msg) || (err as Error).name === "TimeoutError"
      ? "That took too long. Please try again, or ask something shorter."
      : status === 429 ? "The assistant is busy right now. Please try again in a minute." : "The assistant is temporarily unavailable. Please try again.";
    return NextResponse.json({ error: friendly }, { status: 502 });
  }
}
