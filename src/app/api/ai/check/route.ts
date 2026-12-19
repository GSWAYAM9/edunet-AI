import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Signed-in diagnostic: which Gemini models this key can use and whether the configured one answers. */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const requested = new URL(req.url).searchParams.get("model");
  const withSearch = new URL(req.url).searchParams.get("search") === "1";
  const model = requested && /^[a-z0-9.\-]{3,60}$/.test(requested) ? requested : GEMINI_MODEL;
  const out: Record<string, unknown> = { model, withSearch, keySet: Boolean(process.env.GEMINI_API_KEY) };
  let ai;
  try {
    ai = gemini();
  } catch (e) {
    return NextResponse.json({ ...out, error: (e as Error).message });
  }

  const t0 = Date.now();
  try {
    const pager = await ai.models.list({ config: { pageSize: 100, abortSignal: AbortSignal.timeout(12000) } });
    const names: string[] = [];
    for await (const m of pager) {
      if (m.name?.includes("gemini") && (m.supportedActions ?? []).includes("generateContent")) names.push(m.name.replace("models/", ""));
      if (names.length >= 60) break;
    }
    out.listMs = Date.now() - t0;
    out.availableModels = names;
    out.modelAvailable = names.includes(model);
  } catch (e) {
    out.listMs = Date.now() - t0;
    out.listError = String((e as Error).message ?? e).slice(0, 300);
  }

  const t1 = Date.now();
  try {
    const res = await ai.models.generateContent({
      model,
      contents: withSearch ? "Use Google Search: what is today's top news headline in India? One line." : "Reply with the single word: ready",
      config: { abortSignal: AbortSignal.timeout(25000), ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}) },
    });
    out.generateMs = Date.now() - t1;
    out.reply = (res.text ?? "").slice(0, 100);
    if (withSearch) out.groundingSources = res.candidates?.[0]?.groundingMetadata?.groundingChunks?.length ?? 0;
  } catch (e) {
    out.generateMs = Date.now() - t1;
    out.generateError = String((e as Error).message ?? e).slice(0, 400);
  }
  return NextResponse.json(out);
}
