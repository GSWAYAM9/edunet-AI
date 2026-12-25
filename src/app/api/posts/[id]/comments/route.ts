import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { moderate } from "@/lib/moderation";
import { notify } from "@/lib/notify";

type C = { id: number; body: string; created_at: string; user_id: string; name: string; image: string | null; designation: string | null; organization: string | null; moderation: string };

async function session() { return (await auth.api.getSession({ headers: await headers() }))?.user ?? null; }

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await session();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const rows = await query<C>(
    `SELECT k.id, k.body, k.created_at, k.user_id, k.moderation, x.name, x.image, x.designation, x.organization
     FROM post_comments k JOIN "user" x ON x.id=k.user_id
     WHERE k.post_id=$1 AND (k.moderation='ok' OR k.user_id=$2) ORDER BY k.created_at LIMIT 200`, [Number((await params).id) || 0, u.id]);
  return NextResponse.json({ comments: rows });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await session();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const postId = Number((await params).id) || 0;
  const body = String(((await req.json().catch(() => ({}))) as { body?: string }).body ?? "").trim().slice(0, 1250);
  if (!body) return NextResponse.json({ error: "Write a comment first." }, { status: 400 });
  const post = await queryOne<{ user_id: string }>(`SELECT user_id FROM posts WHERE id=$1`, [postId]);
  if (!post) return NextResponse.json({ error: "This post was removed." }, { status: 404 });
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM post_comments WHERE user_id=$1 AND created_at > now() - interval '10 minutes'`, [u.id]);
  if ((recent?.n ?? 0) >= 30) return NextResponse.json({ error: "You're commenting very fast. Please wait a few minutes." }, { status: 429 });
  const v = await moderate(body, "comment", u.id);
  if (v.status === "blocked") return NextResponse.json({ error: `This comment can't be posted: ${v.reason}.` }, { status: 400 });
  const row = await queryOne<{ id: number; created_at: string }>(
    `INSERT INTO post_comments (post_id, user_id, body, moderation) VALUES ($1,$2,$3,$4) RETURNING id, created_at`,
    [postId, u.id, body, v.status === "flagged" ? "flagged" : "ok"]);
  if (post.user_id !== u.id && v.status === "ok") await notify(post.user_id, "message", `${u.name} commented on your post`, body.slice(0, 120), "/dashboard");
  return NextResponse.json({ id: row!.id, created_at: row!.created_at, underReview: v.status === "flagged" });
}

/** DELETE ?comment=<id> removes your own comment, or any comment on your own post. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await session();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const cid = Number(new URL(req.url).searchParams.get("comment")) || 0;
  await query(`DELETE FROM post_comments k USING posts p WHERE k.id=$1 AND k.post_id=$2 AND p.id=k.post_id AND (k.user_id=$3 OR p.user_id=$3)`, [cid, Number((await params).id) || 0, u.id]);
  return NextResponse.json({ ok: true });
}
