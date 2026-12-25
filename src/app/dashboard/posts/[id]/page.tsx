import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/session";
import { queryOne } from "@/lib/db";
import { PostCard, type Post } from "@/components/feed/PostCard";

export const metadata = { title: "Post – EduConnect" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const post = await queryOne<Post>(
    `SELECT p.id, p.user_id, p.kind, p.title, p.content, p.tag, p.media, p.moderation, p.created_at,
            x.name, x.image, x.designation, x.organization, x.role,
            (SELECT count(*) FROM post_likes l WHERE l.post_id=p.id)::int AS likes,
            EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$2) AS liked,
            (SELECT count(*) FROM post_comments k WHERE k.post_id=p.id AND (k.moderation='ok' OR k.user_id=$2))::int AS comments,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id) AS following
     FROM posts p JOIN "user" x ON x.id=p.user_id WHERE p.id=$1 AND (p.moderation='ok' OR p.user_id=$2)`, [id, u.id]);
  if (!post) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900/60 hover:text-ink-900"><ArrowLeft size={15} /> Back to feed</Link>
      <PostCard post={{ ...post, created_at: new Date(post.created_at).toISOString() }} me={{ id: u.id, name: u.name, image: u.image ?? null }} />
    </div>
  );
}
