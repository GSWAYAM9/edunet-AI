import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { gemini, GEMINI_MODEL } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Signed-in diagnostic: which Gemini models this key can use and whether the configured one answers. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const out: Record<string, unknown> = { model: GEMINI_MODEL, keySet: Boolean(process.env.GEMINI_API_KEY) };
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
    out.configuredModelAvailable = names.includes(GEMINI_MODEL);
  } catch (e) {
    out.listMs = Date.now() - t0;
    out.listError = String((e as Error).message ?? e).slice(0, 300);
  }

  const t1 = Date.now();
  try {
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: "Reply with the single word: ready",
      config: { abortSignal: AbortSignal.timeout(25000) },
    });
    out.generateMs = Date.now() - t1;
    out.reply = (res.text ?? "").slice(0, 100);
  } catch (e) {
    out.generateMs = Date.now() - t1;
    out.generateError = String((e as Error).message ?? e).slice(0, 400);
  }
  return NextResponse.json(out);
}
