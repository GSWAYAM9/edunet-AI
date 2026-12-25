import Link from "next/link";
import { Building2, MapPin, Sparkles } from "lucide-react";
import { queryOne } from "@/lib/db";
import { Avatar } from "@/components/ui";
import { ClampText } from "./ClampText";

type U = { id: string; name: string; image?: string | null; role?: string | null; designation?: string | null; organization?: string | null; city?: string | null; country?: string | null; bio?: string | null };

/** LinkedIn-style identity card for the Home page: cover, photo, name, position, description and network counts. */
export async function HomeProfileCard({ u }: { u: U }) {
  const s = await queryOne<{ connections: number; followers: number; contacts: number }>(
    `SELECT (SELECT count(*) FROM follows a JOIN follows b ON b.follower_id=a.following_id AND b.following_id=a.follower_id WHERE a.follower_id=$1)::int AS connections,
            (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers,
            (SELECT count(DISTINCT CASE WHEN sender_id=$1 THEN receiver_id ELSE sender_id END) FROM messages WHERE sender_id=$1 OR receiver_id=$1)::int AS contacts`, [u.id]);
  const headline = [u.designation, u.organization].filter(Boolean).join(u.role === "vendor" ? " · " : " at ");
  return (
    <div className="space-y-3">
      <section className="card overflow-hidden">
        <div className="relative h-16 bg-ink-900">
          <div className="grain absolute inset-0" />
          <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-gold-500/30 blur-2xl" />
        </div>
        <div className="px-4 pb-4">
          <Link href="/dashboard/profile" className="relative -mt-9 inline-block rounded-full ring-4 ring-white">
            <Avatar name={u.name} image={u.image ?? null} size={72} />
          </Link>
          <Link href="/dashboard/profile" className="mt-2 block text-lg font-bold leading-tight hover:underline">{u.name}</Link>
          {headline && <p className="mt-0.5 text-sm text-ink-900/75">{headline}</p>}
          {(u.city || u.country) && <p className="mt-1 flex items-center gap-1 text-xs text-ink-900/50"><MapPin size={12} /> {[u.city, u.country].filter(Boolean).join(", ")}</p>}
          {u.organization && <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-ink-900/75"><Building2 size={14} className="text-ink-900/45" /> {u.organization}</p>}
          {u.bio ? (
            <>
            <ClampText text={u.bio} lines={3} className="mt-3 lg:hidden border-t border-ink-900/10 pt-3 text-[0.82rem] leading-relaxed text-ink-900/75" />
            <ClampText text={u.bio} lines={6} className="hidden lg:block mt-3 border-t border-ink-900/10 pt-3 text-[0.82rem] leading-relaxed text-ink-900/75" />
            </>
          ) : (
            <Link href="/dashboard/profile" className="mt-3 flex items-center gap-1.5 border-t border-ink-900/10 pt-3 text-xs font-semibold text-gold-600 hover:underline">
              <Sparkles size={13} /> Add a description with AI
            </Link>
          )}
        </div>
      </section>
      <section className="card hidden divide-y divide-ink-900/5 text-sm lg:block">
        {([["Connections", s?.connections ?? 0, "/dashboard/connections"], ["Followers", s?.followers ?? 0, "/dashboard/connections?tab=followers"], ["Contacts", s?.contacts ?? 0, "/dashboard/network?tab=messages"]] as const).map(([k, v, href]) => (
          <Link key={k} href={href} className="flex items-center justify-between px-4 py-2.5 hover:bg-paper">
            <span className="font-medium text-ink-900/70">{k}</span><span className="font-bold text-gold-600">{v}</span>
          </Link>
        ))}
      </section>
    </div>
  );
}
