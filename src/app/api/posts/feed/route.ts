import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { feedPage } from "@/lib/posts";

/** GET /api/posts/feed?tab=foryou|network|user&user=<id>&cursor=<cursor> */
export async function GET(req: Request) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const tab = sp.get("tab") === "network" ? "network" : sp.get("tab") === "user" ? "user" : "foryou";
  const data = await feedPage(s.user.id, { tab, cursor: sp.get("cursor"), userId: sp.get("user")?.slice(0, 64) });
  return NextResponse.json(data);
}
