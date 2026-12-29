import { NextResponse, after } from "next/server";
import { getSession } from "@/lib/session";
import { latestNews, refreshIfDue } from "@/lib/edu-news";

export const maxDuration = 60;
const PAGE = 15;

/** GET /api/news?offset=0[&refresh=1] — education news for the feed (newest first). refresh=1 asks for the latest news (at most hourly). */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const offset = Math.max(0, Math.min(1000, Number(sp.get("offset")) || 0));
  const refreshing = await refreshIfDue((task) => after(task), sp.get("refresh") === "1");
  const items = await latestNews(PAGE + 1, offset);
  return NextResponse.json({ items: items.slice(0, PAGE), next: items.length > PAGE ? offset + PAGE : null, refreshing });
}
