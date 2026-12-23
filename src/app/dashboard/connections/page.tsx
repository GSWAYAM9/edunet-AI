import Link from "next/link";
import { MessageSquare, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { suggestConnections } from "@/lib/matching";
import { Avatar, Empty, PageHeader, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleFollow } from "../actions";

export const metadata = { title: "Connections – Principals Connect AI" };

type Person = { id: string; name: string; image: string | null; role: string | null; designation: string | null; organization: string | null; city: string | null; country: string | null };

function PersonCard({ p, following, reasons, score }: { p: Person; following: boolean; reasons?: string[]; score?: number }) {
  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-center gap-3">
        <Link href={`/dashboard/people/${p.id}`}><Avatar name={p.name} image={p.image} size={46} /></Link>
        <div className="min-w-0">
          <Link href={`/dashboard/people/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
          <p className="truncate text-xs text-ink-900/55">{[p.designation, p.organization].filter(Boolean).join(" · ") || "Member"}</p>
          <p className="truncate text-xs text-ink-900/45">{[p.city, p.country].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      {reasons && reasons.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">{reasons.map((r) => <span key={r} className="chip">{r}</span>)}</div>
      )}
      <div className="mt-auto flex items-center gap-2 pt-4">
        <form action={toggleFollow}>
          <input type="hidden" name="userId" value={p.id} />
          <SubmitButton className={following ? "btn-ghost btn-sm" : "btn-primary btn-sm"}>{following ? "Following" : "Connect"}</SubmitButton>
        </form>
        <Link href={`/dashboard/network?tab=messages&with=${p.id}`} className="btn-ghost btn-sm"><MessageSquare size={13} /> Message</Link>
        {score !== undefined && <span className="ml-auto text-xs font-semibold text-ink-900/45">{Math.min(99, score)}% fit</span>}
      </div>
    </div>
  );
}

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const tab = ["suggested", "following", "followers"].includes(t ?? "") ? t! : "suggested";
  const u = await requireUser();
  const [counts] = await query<{ following: number; followers: number }>(
    `SELECT (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following, (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers`, [u.id]);

  return (
    <>
      <PageHeader icon={Users} accent="bg-sky-500" title="Connections"
        subtitle="Connection AI recommends people you should know, based on location, board, role, subject, shared interests and mutual connections." />
      <Tabs base="/dashboard/connections" current={tab} tabs={[
        { id: "suggested", label: "✨ Suggested for you" },
        { id: "following", label: `Following (${counts.following})` },
        { id: "followers", label: `Followers (${counts.followers})` },
      ]} />
      {tab === "suggested" && <Suggested userId={u.id} me={u} />}
      {tab !== "suggested" && <List userId={u.id} mode={tab as "following" | "followers"} />}
    </>
  );
}

async function Suggested({ me }: { userId: string; me: Parameters<typeof suggestConnections>[0] }) {
  const people = await suggestConnections(me, 18);
  if (!people.length) return <Empty title="No suggestions yet" hint="As more principals, teachers and vendors join, recommendations will appear here." />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {people.map((p) => <PersonCard key={p.id} p={p as unknown as Person} following={false} reasons={p.reasons} score={p.score} />)}
    </div>
  );
}

async function List({ userId, mode }: { userId: string; mode: "following" | "followers" }) {
  const rows = await query<Person & { i_follow: boolean }>(
    mode === "following"
      ? `SELECT u.id, u.name, u.image, u.role, u.designation, u.organization, u.city, u.country, true AS i_follow
         FROM follows f JOIN "user" u ON u.id=f.following_id WHERE f.follower_id=$1 ORDER BY f.created_at DESC`
      : `SELECT u.id, u.name, u.image, u.role, u.designation, u.organization, u.city, u.country,
                EXISTS (SELECT 1 FROM follows x WHERE x.follower_id=$1 AND x.following_id=u.id) AS i_follow
         FROM follows f JOIN "user" u ON u.id=f.follower_id WHERE f.following_id=$1 ORDER BY f.created_at DESC`,
    [userId],
  );
  if (!rows.length) return <Empty title={mode === "following" ? "You're not following anyone yet" : "No followers yet"} hint="Start with the Suggested tab." />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((p) => <PersonCard key={p.id} p={p} following={p.i_follow} />)}
    </div>
  );
}
