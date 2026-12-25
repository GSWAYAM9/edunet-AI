import { Suspense } from "react";
import { Feed } from "@/components/feed/Feed";
import type { Post } from "@/components/feed/PostCard";
import { feedPage } from "@/lib/posts";

/** A member's own posts, shown on their profile. */
export async function Activity({ userId, me }: { userId: string; me: { id: string; name: string; image: string | null } }) {
  const page = await feedPage(me.id, { tab: "user", userId });
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-lg font-bold">Activity</h2>
      <Suspense><Feed mode="user" userId={userId} me={me} initial={page.posts as Post[]} initialNext={page.next} /></Suspense>
    </section>
  );
}
