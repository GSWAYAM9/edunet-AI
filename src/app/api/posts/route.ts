import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { moderate } from "@/lib/moderation";
import { VIDEO_HOST, youtubeId, type Media } from "@/lib/posts";

const TAGS = ["Leadership", "Academics", "Technology", "Wellbeing", "Admissions", "Events", "Question", "Hiring", "Products"];

async function me() {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.user ?? null;
}

/** Creates a post or article. Body: { kind, title?, content, tag?, media: Media[] } */
export async function POST(req: Request) {
  const u = await me();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { kind?: string; title?: string; content?: string; tag?: string; media?: Media[] };
  const kind = b.kind === "article" ? "article" : "post";
  const title = kind === "article" ? String(b.title ?? "").replace(/\s+/g, " ").trim().slice(0, 150) : null;
  const content = String(b.content ?? "").replace(/\r/g, "").replace(/\n{4,}/g, "\n\n\n").trim().slice(0, kind === "article" ? 20000 : 3000);
  const tag = TAGS.includes(String(b.tag)) ? String(b.tag) : null;

  // Media: up to 6 photos uploaded by this member, or one video (uploaded to Blob, or a YouTube link).
  const media: Media[] = [];
  const raw = Array.isArray(b.media) ? b.media.slice(0, 6) : [];
  const imageIds = raw.filter((m) => m?.type === "image").map((m) => String(m.url).match(/^\/api\/media\/([A-Za-z0-9_-]{10,40})$/)?.[1]).filter(Boolean) as string[];
  if (imageIds.length) {
    const own = await query<{ id: string; width: number | null; height: number | null }>(`SELECT id, width, height FROM post_images WHERE user_id=$1 AND id = ANY($2::text[])`, [u.id, imageIds]);
    for (const id of imageIds) { const r = own.find((x) => x.id === id); if (r) media.push({ type: "image", url: `/api/media/${id}`, w: r.width ?? undefined, h: r.height ?? undefined }); }
  }
  const video = raw.find((m) => m?.type === "video" && typeof m.url === "string" && VIDEO_HOST.test(m.url));
  if (video && !media.length) media.push({ type: "video", url: video.url });
  const yt = !media.length ? youtubeId(content) : null;
  if (yt) media.push({ type: "youtube", url: yt });

  if (kind === "article" && (!title || content.length < 20)) return NextResponse.json({ error: "An article needs a headline and some text." }, { status: 400 });
  if (!content && !media.length) return NextResponse.json({ error: "Write something or add a photo or video." }, { status: 400 });

  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE user_id=$1 AND created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= 20) return NextResponse.json({ error: "You've posted a lot in the last hour. Please try again later." }, { status: 429 });

  const text = [title, content].filter(Boolean).join("\n");
  const v = text ? await moderate(text, kind === "article" ? "article" : "network post", u.id) : { status: "ok" as const, reason: null };
  if (v.status === "blocked") return NextResponse.json({ error: `This can't be posted: ${v.reason}.` }, { status: 400 });
  const row = await queryOne<{ id: number }>(
    `INSERT INTO posts (user_id, kind, title, content, tag, media, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [u.id, kind, title, content, tag, JSON.stringify(media), v.status === "flagged" ? "flagged" : "ok", v.reason]);
  return NextResponse.json({ id: row!.id, underReview: v.status === "flagged", reason: v.reason });
}

/** Deletes your own post: DELETE /api/posts?id=123 */
export async function DELETE(req: Request) {
  const u = await me();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("id")) || 0;
  await query(`DELETE FROM posts WHERE id=$1 AND user_id=$2`, [id, u.id]);
  return NextResponse.json({ ok: true });
}
