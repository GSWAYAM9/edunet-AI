import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

/** Toggles your like on a post; returns the new state. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const postId = Number((await params).id) || 0;
  const del = await query(`DELETE FROM post_likes WHERE post_id=$1 AND user_id=$2 RETURNING post_id`, [postId, s.user.id]);
  if (!del.length) await query(`INSERT INTO post_likes (post_id, user_id) SELECT id, $2 FROM posts WHERE id=$1 ON CONFLICT DO NOTHING`, [postId, s.user.id]);
  const c = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM post_likes WHERE post_id=$1`, [postId]);
  return NextResponse.json({ liked: !del.length, likes: c?.n ?? 0 });
}
