import Link from "next/link";
import { Heart, MessageSquare, Trash2, Users } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Avatar, Empty, FilterBar, PageHeader, Tabs, fmtDateTime } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createPost, deletePost, sendMessage, toggleFollow, toggleLike } from "../actions";
import { ROLES } from "@/lib/modules";

export const metadata = { title: "Principals Network – Principals Connect AI" };

type SP = Promise<{ tab?: string; q?: string; role?: string; country?: string; with?: string }>;
const TAGS = ["Leadership", "Academics", "Technology", "Wellbeing", "Admissions", "Events", "Question"];

export default async function NetworkPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["feed", "people", "messages"].includes(sp.tab ?? "") ? sp.tab! : "feed";
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={Users} accent="bg-sky-500" title="Principals Network"
        subtitle="Connect, follow, message and share educational experiences with school leaders worldwide." />
      <Tabs base="/dashboard/network" current={tab} tabs={[{ id: "feed", label: "Feed" }, { id: "people", label: "Find people" }, { id: "messages", label: "Messages" }]} />
      {tab === "feed" && <Feed userId={u.id} name={u.name} image={u.image ?? null} />}
      {tab === "people" && <People userId={u.id} sp={sp} />}
      {tab === "messages" && <Messages userId={u.id} withId={sp.with} />}
    </>
  );
}

async function Feed({ userId, name, image }: { userId: string; name: string; image: string | null }) {
  const posts = await query<{
    id: number; content: string; tag: string | null; created_at: string; user_id: string; name: string; image: string | null;
    designation: string | null; organization: string | null; likes: number; liked: boolean; moderation: string;
  }>(
    `SELECT p.id, p.content, p.tag, p.moderation, p.created_at, p.user_id, u.name, u.image, u.designation, u.organization,
            (SELECT count(*) FROM post_likes l WHERE l.post_id=p.id)::int AS likes,
            EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$1) AS liked
     FROM posts p JOIN "user" u ON u.id=p.user_id
     WHERE p.moderation='ok' OR p.user_id=$1
     ORDER BY (p.user_id IN (SELECT following_id FROM follows WHERE follower_id=$1) OR p.user_id=$1) DESC, p.created_at DESC
     LIMIT 50`,
    [userId],
  );
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <form action={createPost} className="card p-5">
        <div className="flex gap-3">
          <Avatar name={name} image={image} />
          <textarea name="content" required maxLength={3000} placeholder="Share an experience, initiative or question with school leaders…"
            className="min-h-24 flex-1 resize-y rounded-xl bg-paper px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ink-700/15" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 pl-[3.25rem]">
          <select name="tag" className="input w-auto py-1.5 text-xs">
            <option value="">Add a topic</option>
            {TAGS.map((t) => <option key={t}>{t}</option>)}
          </select>
          <SubmitButton>Post</SubmitButton>
        </div>
      </form>
      {posts.length === 0 ? (
        <Empty title="No posts yet" hint="Be the first to share an experience with the network." />
      ) : posts.map((p) => (
        <article key={p.id} className="card p-5">
          <header className="flex items-center gap-3">
            <Link href={`/dashboard/people/${p.user_id}`}><Avatar name={p.name} image={p.image} /></Link>
            <div className="min-w-0 flex-1">
              <Link href={`/dashboard/people/${p.user_id}`} className="text-sm font-semibold hover:underline">{p.name}</Link>
              <p className="truncate text-xs text-ink-900/55">{[p.designation, p.organization].filter(Boolean).join(" · ")} · {fmtDateTime(p.created_at)}</p>
            </div>
            {p.tag && <span className="chip">{p.tag}</span>}{p.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
          </header>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{p.content}</p>
          <footer className="mt-4 flex items-center gap-2 border-t border-ink-900/5 pt-3">
            <form action={toggleLike}>
              <input type="hidden" name="id" value={p.id} />
              <button className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${p.liked ? "bg-rose-50 text-rose-600" : "text-ink-900/60 hover:bg-paper"}`}>
                <Heart size={15} fill={p.liked ? "currentColor" : "none"} /> {p.likes}
              </button>
            </form>
            {p.user_id !== userId && (
              <Link href={`/dashboard/network?tab=messages&with=${p.user_id}`} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm text-ink-900/60 hover:bg-paper">
                <MessageSquare size={15} /> Message
              </Link>
            )}
            {p.user_id === userId && (
              <form action={deletePost} className="ml-auto">
                <input type="hidden" name="id" value={p.id} />
                <button className="rounded-full p-1.5 text-ink-900/40 hover:bg-rose-50 hover:text-rose-600" title="Delete"><Trash2 size={15} /></button>
              </form>
            )}
          </footer>
        </article>
      ))}
    </div>
  );
}

async function People({ userId, sp }: { userId: string; sp: { q?: string; role?: string; country?: string } }) {
  const params: unknown[] = [userId];
  const where = [`u.id <> $1`];
  if (sp.q) { params.push(`%${sp.q}%`); where.push(`(u.name ILIKE $${params.length} OR u.organization ILIKE $${params.length} OR u.designation ILIKE $${params.length} OR u.bio ILIKE $${params.length} OR u.city ILIKE $${params.length})`); }
  if (sp.role) { params.push(sp.role); where.push(`u.role = $${params.length}`); }
  if (sp.country) { params.push(`%${sp.country}%`); where.push(`u.country ILIKE $${params.length}`); }
  const people = await query<{
    id: string; name: string; image: string | null; role: string | null; designation: string | null; organization: string | null;
    city: string | null; country: string | null; board: string | null; experienceYears: number | null; bio: string | null; following: boolean; followers: number;
  }>(
    `SELECT u.id, u.name, u.image, u.role, u.designation, u.organization, u.city, u.country, u.board, u."experienceYears", u.bio,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=u.id) AS following,
            (SELECT count(*) FROM follows f WHERE f.following_id=u.id)::int AS followers
     FROM "user" u WHERE ${where.join(" AND ")} ORDER BY u."createdAt" DESC LIMIT 60`,
    params,
  );
  return (
    <>
      <FilterBar>
        <input name="tab" type="hidden" value="people" />
        <input name="q" defaultValue={sp.q} placeholder="Name, school, subject, city…" className="input min-w-52 flex-1" />
        <select name="role" defaultValue={sp.role ?? ""} className="input w-auto">
          <option value="">All members</option>
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <input name="country" defaultValue={sp.country} placeholder="Country" className="input w-40" />
      </FilterBar>
      {people.length === 0 ? <Empty title="No members found" hint="Try a broader search." /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {people.map((p) => (
            <div key={p.id} className="card flex flex-col p-5">
              <div className="flex items-center gap-3">
                <Link href={`/dashboard/people/${p.id}`}><Avatar name={p.name} image={p.image} size={48} /></Link>
                <div className="min-w-0">
                  <Link href={`/dashboard/people/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
                  <p className="truncate text-xs text-ink-900/55">{p.designation}{p.organization ? ` · ${p.organization}` : ""}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.role && <span className="chip capitalize">{p.role}</span>}
                {p.board && <span className="chip">{p.board}</span>}
                {(p.city || p.country) && <span className="chip">{[p.city, p.country].filter(Boolean).join(", ")}</span>}
                {p.experienceYears ? <span className="chip">{p.experienceYears} yrs</span> : null}
              </div>
              {p.bio && <p className="mt-3 line-clamp-3 text-sm text-ink-900/65">{p.bio}</p>}
              <div className="mt-auto flex items-center gap-2 pt-4">
                <form action={toggleFollow}>
                  <input type="hidden" name="userId" value={p.id} />
                  <SubmitButton className={p.following ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>{p.following ? "Following" : "Follow"}</SubmitButton>
                </form>
                <Link href={`/dashboard/network?tab=messages&with=${p.id}`} className="btn-ghost btn-sm"><MessageSquare size={13} /> Message</Link>
                <span className="ml-auto text-xs text-ink-900/45">{p.followers} followers</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

async function Messages({ userId, withId }: { userId: string; withId?: string }) {
  const convos = await query<{ other: string; name: string; image: string | null; last: string; at: string; unread: number }>(
    `WITH m AS (
       SELECT CASE WHEN sender_id=$1 THEN receiver_id ELSE sender_id END AS other, body, created_at,
              (receiver_id=$1 AND NOT read) AS unread
       FROM messages WHERE sender_id=$1 OR receiver_id=$1)
     SELECT DISTINCT ON (m.other) m.other, u.name, u.image, m.body AS last, m.created_at AS at,
            (SELECT count(*) FROM m m2 WHERE m2.other=m.other AND m2.unread)::int AS unread
     FROM m JOIN "user" u ON u.id=m.other ORDER BY m.other, m.created_at DESC`,
    [userId],
  );
  convos.sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const other = withId ? await queryOne<{ id: string; name: string; image: string | null; designation: string | null; organization: string | null }>(
    `SELECT id, name, image, designation, organization FROM "user" WHERE id=$1 AND id<>$2`, [withId, userId]) : null;
  const thread = other ? await query<{ id: number; sender_id: string; body: string; created_at: string }>(
    `SELECT id, sender_id, body, created_at FROM messages
     WHERE (sender_id=$1 AND receiver_id=$2) OR (sender_id=$2 AND receiver_id=$1) ORDER BY created_at LIMIT 300`, [userId, other.id]) : [];
  if (other) await query(`UPDATE messages SET read=true WHERE receiver_id=$1 AND sender_id=$2 AND NOT read`, [userId, other.id]);

  return (
    <div className="card grid min-h-[32rem] overflow-hidden md:grid-cols-[18rem_1fr]">
      <aside className="border-b border-ink-900/5 md:border-b-0 md:border-r">
        {convos.length === 0 ? (
          <p className="p-5 text-sm text-ink-900/55">No conversations yet. Message someone from <Link className="font-semibold underline" href="/dashboard/network?tab=people">Find people</Link>.</p>
        ) : convos.map((c) => (
          <Link key={c.other} href={`/dashboard/network?tab=messages&with=${c.other}`}
            className={`flex items-center gap-3 px-4 py-3 hover:bg-paper ${c.other === other?.id ? "bg-paper" : ""}`}>
            <Avatar name={c.name} image={c.image} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{c.name}</p>
              <p className="truncate text-xs text-ink-900/55">{c.last}</p>
            </div>
            {c.unread > 0 && c.other !== other?.id && <span className="rounded-full bg-gold-500 px-1.5 text-[0.65rem] font-bold">{c.unread}</span>}
          </Link>
        ))}
      </aside>
      <section className="flex flex-col">
        {!other ? (
          <div className="grid flex-1 place-items-center p-8 text-center text-sm text-ink-900/50">Select a conversation</div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-ink-900/5 px-5 py-3">
              <Avatar name={other.name} image={other.image} size={36} />
              <div>
                <p className="text-sm font-semibold">{other.name}</p>
                <p className="text-xs text-ink-900/55">{[other.designation, other.organization].filter(Boolean).join(" · ")}</p>
              </div>
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto p-5">
              {thread.length === 0 && <p className="text-center text-sm text-ink-900/45">Say hello 👋</p>}
              {thread.map((m) => (
                <div key={m.id} className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${m.sender_id === userId ? "ml-auto rounded-br-sm bg-ink-900 text-white" : "rounded-bl-sm bg-paper"}`}>
                  {m.body}
                  <span className={`mt-0.5 block text-[0.65rem] ${m.sender_id === userId ? "text-white/50" : "text-ink-900/40"}`}>{fmtDateTime(m.created_at)}</span>
                </div>
              ))}
            </div>
            <form action={sendMessage} className="flex gap-2 border-t border-ink-900/5 p-3">
              <input type="hidden" name="to" value={other.id} />
              <input name="body" required maxLength={4000} autoComplete="off" placeholder="Write a message…" className="input flex-1" />
              <SubmitButton>Send</SubmitButton>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
