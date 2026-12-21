import Link from "next/link";
import { ArrowRight, Briefcase, CalendarDays, MapPin, Sparkles } from "lucide-react";
import { MODULES } from "@/lib/modules";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Avatar, Stat, TZ, fmtDateTime, fmtDay, fmtMon } from "@/components/ui";
import { toggleFollow } from "./actions";
import { VerifyEmailBanner } from "./VerifyEmailBanner";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Dashboard – Principals Connect AI" };

export default async function Overview({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  const { verified } = await searchParams;
  const u = await requireUser();
  const [counts, jobs, events, people] = await Promise.all([
    queryOne<{ following: number; followers: number; applications: number; enquiries: number; enrolments: number; unread: number }>(
      `SELECT (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following,
              (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers,
              (SELECT count(*) FROM job_applications WHERE user_id=$1)::int AS applications,
              (SELECT count(*) FROM enquiries WHERE user_id=$1)::int AS enquiries,
              (SELECT count(*) FROM enrollments WHERE user_id=$1)::int AS enrolments,
              (SELECT count(*) FROM messages WHERE receiver_id=$1 AND NOT read)::int AS unread`,
      [u.id],
    ),
    query<{ id: number; title: string; school_name: string; city: string | null; country: string; accommodation: boolean }>(
      `SELECT id, title, school_name, city, country, accommodation FROM jobs ORDER BY created_at DESC LIMIT 4`,
    ),
    query<{ id: number; title: string; kind: string; starts_at: string; location: string }>(
      `SELECT id, title, kind, starts_at, location FROM events WHERE starts_at >= now() ORDER BY starts_at LIMIT 4`,
    ),
    query<{ id: string; name: string; image: string | null; designation: string | null; organization: string | null; city: string | null }>(
      `SELECT id, name, image, designation, organization, city FROM "user"
       WHERE id <> $1 AND id NOT IN (SELECT following_id FROM follows WHERE follower_id=$1)
       ORDER BY (country = $2) DESC, "createdAt" DESC LIMIT 4`,
      [u.id, u.country ?? ""],
    ),
  ]);

  const first = u.name.split(" ")[0];
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-8">
      <VerifyEmailBanner email={u.email} verified={Boolean(u.emailVerified)} justVerified={verified === "1"} />
      {/* Welcome + AI */}
      <section className="relative overflow-hidden rounded-3xl bg-ink-900 p-7 text-white sm:p-9">
        <div className="grain absolute inset-0" />
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative">
          <p className="text-sm text-white/60">{greet},</p>
          <h1 className="h-display mt-1 text-3xl font-semibold sm:text-4xl">{first} 👋</h1>
          <p className="mt-2 max-w-xl text-sm text-white/65">Ask your AI assistant anything about hiring, vendors, partnerships, tours or school operations.</p>
          <form action="/dashboard/assistant" className="mt-6 flex max-w-2xl items-center gap-2 rounded-full bg-white p-1.5 pl-5">
            <Sparkles size={18} className="shrink-0 text-gold-600" />
            <input name="q" required placeholder="e.g. Find an experienced mathematics teacher for my CBSE school"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-900/40" />
            <button className="btn-gold">Ask AI <ArrowRight size={15} /></button>
          </form>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Connections" value={counts?.following ?? 0} hint={`${counts?.followers ?? 0} followers`} />
        <Stat label="Job applications" value={counts?.applications ?? 0} />
        <Stat label="Enquiries & quotes" value={counts?.enquiries ?? 0} />
        <Stat label="Unread messages" value={counts?.unread ?? 0} hint={`${counts?.enrolments ?? 0} enrolments & RSVPs`} />
      </section>

      {/* All features */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-lg font-bold">Your platform</h2>
          <p className="text-xs text-ink-900/50">{MODULES.length - 1} modules + AI Assistant</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {MODULES.map((m) => (
            <Link key={m.slug} href={`/dashboard/${m.slug}`} className="card group flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white ${m.accent}`}><m.icon size={20} /></span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold">{m.name}
                  <ArrowRight size={14} className="text-ink-900/30 transition group-hover:translate-x-0.5 group-hover:text-ink-900" /></p>
                <p className="mt-0.5 line-clamp-2 text-sm text-ink-900/55">{m.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-1">
          <h3 className="mb-4 flex items-center gap-2 font-semibold"><Briefcase size={16} /> Latest vacancies</h3>
          {jobs.length === 0 && <p className="text-sm text-ink-900/55">No vacancies yet. Schools can post one in the Job Portal.</p>}
          <ul className="space-y-3">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={`/dashboard/jobs#job-${j.id}`} className="block rounded-xl p-2 -m-2 hover:bg-paper">
                  <p className="text-sm font-semibold">{j.title}</p>
                  <p className="text-xs text-ink-900/55">{j.school_name} · {j.city ?? j.country}{j.accommodation ? " · 🏠" : ""}</p>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/jobs" className="mt-4 inline-flex text-sm font-semibold text-ink-700 hover:underline">All jobs →</Link>
        </div>

        <div className="card p-5">
          <h3 className="mb-4 flex items-center gap-2 font-semibold"><CalendarDays size={16} /> Upcoming events</h3>
          {events.length === 0 && <p className="text-sm text-ink-900/55">No upcoming events yet.</p>}
          <ul className="space-y-3">
            {events.map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-center text-[0.65rem] font-bold leading-tight">
                  {fmtDay(e.starts_at)}<br />
                  {fmtMon(e.starts_at)}
                </span>
                <div>
                  <p className="text-sm font-semibold">{e.title}</p>
                  <p className="text-xs text-ink-900/55">{e.kind} · {e.location} · {fmtDateTime(e.starts_at)}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/events" className="mt-4 inline-flex text-sm font-semibold text-ink-700 hover:underline">All events →</Link>
        </div>

        <div className="card p-5">
          <h3 className="mb-4 font-semibold">People you may know</h3>
          {people.length === 0 ? (
            <p className="text-sm text-ink-900/55">As more school leaders join, suggestions will appear here.</p>
          ) : (
            <ul className="space-y-3">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.name} image={p.image} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <p className="truncate text-xs text-ink-900/55">{[p.designation, p.organization].filter(Boolean).join(" · ") || p.city}</p>
                  </div>
                  <form action={toggleFollow}>
                    <input type="hidden" name="userId" value={p.id} />
                    <SubmitButton className="btn-ghost btn-sm">Connect</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/network?tab=people" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ink-700 hover:underline"><MapPin size={13} /> Find people →</Link>
        </div>
      </section>
    </div>
  );
}
