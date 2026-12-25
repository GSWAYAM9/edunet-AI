import "server-only";
import { query } from "./db";

export type Media = { type: "image" | "video" | "youtube"; url: string; w?: number; h?: number };
export type FeedPost = {
  id: number; user_id: string; kind: "post" | "article"; title: string | null; content: string; tag: string | null;
  media: Media[]; moderation: string; mod_reason?: string | null; created_at: string;
  name: string; image: string | null; designation: string | null; organization: string | null; role: string | null;
  likes: number; liked: boolean; comments: number; following: boolean;
};

export const FEED_PAGE = 10;
export const VIDEO_HOST = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

/** Pulls a YouTube video id out of any common YouTube link. */
export function youtubeId(text: string): string | null {
  const m = text.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** Feed page, newest first. "network" = me + people I follow. Cursor is "<iso time>_<id>" of the last post shown. */
export async function feedPage(me: string, opts: { tab: "foryou" | "network" | "user"; cursor?: string | null; userId?: string }) {
  const params: unknown[] = [me];
  const where = [`(p.moderation='ok' OR p.user_id=$1)`];
  if (opts.tab === "network") where.push(`(p.user_id=$1 OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id=$1))`);
  if (opts.tab === "user" && opts.userId) { params.push(opts.userId); where.push(`p.user_id=$${params.length}`); }
  const c = opts.cursor?.match(/^(.+)_(\d+)$/);
  if (c && !isNaN(Date.parse(c[1]))) {
    params.push(c[1], Number(c[2]));
    where.push(`(p.created_at, p.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }
  const rows = await query<FeedPost>(
    `SELECT p.id, p.user_id, p.kind, p.title, p.content, p.tag, p.media, p.moderation, CASE WHEN p.user_id=$1 THEN p.mod_reason END AS mod_reason, p.created_at,
            u.name, u.image, u.designation, u.organization, u.role,
            (SELECT count(*) FROM post_likes l WHERE l.post_id=p.id)::int AS likes,
            EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$1) AS liked,
            (SELECT count(*) FROM post_comments k WHERE k.post_id=p.id AND (k.moderation='ok' OR k.user_id=$1))::int AS comments,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=p.user_id) AS following
     FROM posts p JOIN "user" u ON u.id=p.user_id
     WHERE ${where.join(" AND ")}
     ORDER BY p.created_at DESC, p.id DESC LIMIT ${FEED_PAGE + 1}`, params);
  const more = rows.length > FEED_PAGE;
  const posts = rows.slice(0, FEED_PAGE).map((p) => ({ ...p, created_at: new Date(p.created_at).toISOString() }));
  const last = posts[posts.length - 1];
  return { posts, next: more && last ? `${last.created_at}_${last.id}` : null };
}
