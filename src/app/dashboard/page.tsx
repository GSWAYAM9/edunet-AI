import Link from "next/link";
import { Briefcase, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, Megaphone, Trophy, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { educationFor, jobsMatchingMember, marketingTargets, suggestConnections, vendorCategories } from "@/lib/matching";
import { Avatar, fmtDate, fmtDateTime, fmtDay, fmtMon } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleFollow } from "./actions";
import { HomeProfileCard } from "@/components/profile/HomeProfileCard";
import { Suspense } from "react";
import { Feed } from "@/components/feed/Feed";
import type { Post } from "@/components/feed/PostCard";
import { feedPage } from "@/lib/posts";
import { latestNews, refreshIfDue } from "@/lib/edu-news";
import type { News } from "@/components/feed/NewsCard";
import { after } from "next/server";

export const maxDuration = 60;

export const metadata = { title: "Home – Principals Connect AI" };

type U = Awaited<ReturnType<typeof requireUser>>;

function Card({ title, icon: Icon, href, cta, children }: { title: string; icon: typeof Users; href?: string; cta?: string; children: React.ReactNode }) {
  return (
    <div className="card flex flex-col p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Icon size={16} /> {title}</h3>
      <div className="flex-1">{children}</div>
      {href && <Link href={href} className="mt-4 inline-flex text-sm font-semibold text-ink-700 hover:underline">{cta ?? "See all"} →</Link>}
    </div>
  );
}
const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-ink-900/55">{children}</p>;

export default async function Home() {
  const u = await requireUser();
  const kind = u.role === "teacher" ? "teacher" : u.role === "vendor" ? "vendor" : "principal";
  const [feed, news] = await Promise.all([feedPage(u.id, { tab: "foryou" }), latestNews(16).catch(() => [])]);
  await refreshIfDue((task) => after(task));
  const me = { id: u.id, name: u.name, image: u.image ?? null };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_19rem]">
      <aside className="space-y-4 lg:sticky lg:top-24">
        <HomeProfileCard u={u} />
        {kind !== "vendor" && <div className="hidden lg:block"><JobsMatchCard u={u} /></div>}
      </aside>
      <main className="min-w-0 lg:row-span-2 xl:row-span-1">
        <Suspense><Feed me={me} initial={feed.posts as Post[]} initialNext={feed.next} initialNews={JSON.parse(JSON.stringify(news.slice(0, 15))) as News[]} initialNewsNext={news.length > 15 ? 15 : null} /></Suspense>
      </main>
      <aside className="hidden space-y-4 lg:block xl:sticky xl:top-24">
        {kind === "vendor" ? <VendorHome u={u} /> : <MemberHome u={u} kind={kind} />}
        <p className="px-2 text-[0.7rem] leading-relaxed text-ink-900/40">EduConnect · A Nilaa AI × Go4Guru initiative</p>
      </aside>
    </div>
  );
}

async function JobsMatchCard({ u }: { u: U }) {
  const jobs = await jobsMatchingMember(u, 4);
  return (
    <Card title="✨ Jobs that match you" icon={Briefcase} href="/dashboard/jobs/matches" cta="All matches & live vacancies">
          {jobs.length === 0 ? <Muted>No matching vacancies on the network yet. Live worldwide vacancies are on the matches page.</Muted> : (
            <ul className="space-y-3">
              {jobs.map((j) => (
                <li key={j.id}>
                  <Link href="/dashboard/jobs/matches" className="-m-2 block rounded-xl p-2 hover:bg-paper">
                    <p className="text-sm font-semibold">{j.title} <span className="text-xs font-bold text-emerald-700">{j.score}%</span></p>
                    <p className="text-xs text-ink-900/55">{j.school_name} · {j.city ?? j.country}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
  );
}

async function MemberHome({ u, kind }: { u: U; kind: "principal" | "teacher" }) {
  const [people, edu, apps, plans] = await Promise.all([
    suggestConnections(u, 4),
    educationFor(u),
    kind === "teacher"
      ? query<{ title: string; school_name: string; status: string }>(`SELECT j.title, j.school_name, a.status FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=$1 ORDER BY a.created_at DESC LIMIT 4`, [u.id])
      : Promise.resolve([]),
    kind === "principal"
      ? query<{ id: number; title: string; kind: string; created_at: string }>(`SELECT id, title, kind, created_at FROM erp_plans WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 4`, [u.id])
      : Promise.resolve([] as { id: number; title: string; kind: string; created_at: string }[]),
  ]);
  return (
    <>

      <section className="space-y-4">

        <Card title="✨ People you should know" icon={Users} href="/dashboard/connections" cta="All suggestions">
          {people.length === 0 ? <Muted>Suggestions appear as more educators join.</Muted> : (
            <ul className="space-y-3">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.name ?? "?"} image={(p as { image?: string | null }).image} size={38} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/dashboard/people/${p.id}`} className="block truncate text-sm font-semibold hover:underline">{p.name}</Link>
                    <p className="truncate text-xs text-ink-900/55">{p.reasons[0] ?? p.designation}</p>
                  </div>
                  <form action={toggleFollow}><input type="hidden" name="userId" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Connect</SubmitButton></form>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {kind === "teacher" ? (
          <Card title="My applications" icon={Briefcase} href="/dashboard/jobs?tab=applied">
            {apps.length === 0 ? <Muted>You haven&apos;t applied anywhere yet.</Muted> : (
              <ul className="space-y-2">
                {apps.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate"><b>{a.title}</b> · {a.school_name}</span><span className="chip capitalize">{a.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : (
          <Card title="Upcoming for you" icon={CalendarDays} href="/dashboard/events" cta="All events">
            {edu.events.length === 0 ? <Muted>No upcoming events yet.</Muted> : (
              <ul className="space-y-3">
                {edu.events.slice(0, 4).map((e) => (
                  <li key={e.id} className="flex gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-center text-[0.65rem] font-bold leading-tight">{fmtDay(e.starts_at)}<br />{fmtMon(e.starts_at)}</span>
                    <div><p className="text-sm font-semibold">{e.title}</p><p className="text-xs text-ink-900/55">{e.kind} · {e.location} · {fmtDateTime(e.starts_at)}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </section>

      <section className="space-y-4">
        {kind === "teacher" ? (
        <Card title="✨ Courses recommended for you" icon={GraduationCap} href="/dashboard/training" cta="All training">
          {edu.courses.length === 0 ? <Muted>Recommendations appear as programmes are published. Add your subject to your profile for better picks.</Muted> : (
            <ul className="space-y-3">
              {edu.courses.slice(0, 4).map((t) => (
                <li key={t.id}><p className="text-sm font-semibold">{t.title}</p><p className="text-xs text-ink-900/55">{t.provider} · {t.format} · {t.duration} · {t.reasons.join(", ")}</p></li>
              ))}
            </ul>
          )}
        </Card>
        ) : (
          <Card title="✨ Academic plans" icon={CalendarRange} href="/dashboard/erp/planner" cta="Open Academic Planner">
            {plans.length === 0 ? <Muted>Create AI schemes of work and lesson plans for any class, ready to download as PDF.</Muted> : (
              <ul className="space-y-3">
                {plans.map((pl) => (
                  <li key={pl.id}><Link href={`/dashboard/erp/planner/${pl.id}`} className="-m-2 block rounded-xl p-2 hover:bg-paper"><p className="text-sm font-semibold">{pl.title}</p><p className="text-xs text-ink-900/55">{pl.kind === "lessons" ? "Lesson plans" : "Scheme of work"} · {fmtDate(pl.created_at)}</p></Link></li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card title="✨ Competitions for your students" icon={Trophy} href="/dashboard/exams" cta="All competitive exams">
          {edu.competitions.length === 0 ? <Muted>No upcoming competitions published yet.</Muted> : (
            <ul className="space-y-3">
              {edu.competitions.slice(0, 4).map((e) => (
                <li key={e.id}><p className="text-sm font-semibold">{e.title}</p><p className="text-xs text-ink-900/55">{[e.organizer, `Grades ${e.grades}`, e.exam_date && fmtDate(e.exam_date), ...e.reasons].filter(Boolean).join(" · ")}</p></li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}

async function VendorHome({ u }: { u: U }) {
  const cats = await vendorCategories(u.id, u.vendorCategory);
  const [reqs, targets, people] = await Promise.all([
    query<{ id: number; title: string; category: string; school: string | null; location: string | null; created_at: string }>(
      `SELECT r.id, r.title, r.category, u.organization AS school, r.location, r.created_at FROM school_requirements r JOIN "user" u ON u.id=r.user_id
       WHERE r.status='open' AND r.moderation='ok' AND r.user_id <> $1 AND NOT EXISTS (SELECT 1 FROM requirement_quotes q WHERE q.requirement_id=r.id AND q.vendor_id=$1)
       ORDER BY (r.category = ANY($2::text[])) DESC, r.created_at DESC LIMIT 5`, [u.id, cats]),
    marketingTargets(u.id, cats, 50),
    suggestConnections(u, 4),
  ]);
  return (
    <>
      {cats.length === 0 && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Add your category in <Link href="/dashboard/profile" className="font-semibold underline">Company Profile</Link> and list a product so the AI can match you to schools.
        </p>
      )}
      <section className="space-y-4">
        <Card title="✨ School requirements for you" icon={ClipboardCheck} href="/dashboard/requirements" cta="Quote on requirements">
          {reqs.length === 0 ? <Muted>No open requirements right now. You&apos;ll be notified when one matches.</Muted> : (
            <ul className="space-y-3">
              {reqs.map((r) => (
                <li key={r.id}>
                  <Link href="/dashboard/requirements" className="-m-2 block rounded-xl p-2 hover:bg-paper">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-ink-900/55">{[r.school, r.category, r.location, fmtDate(r.created_at)].filter(Boolean).join(" · ")}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="✨ Schools to reach" icon={Megaphone} href="/dashboard/vendor/marketing" cta="Open Marketing AI">
          {targets.length === 0 ? <Muted>Matching schools will appear as they join and post needs in your category.</Muted> : (
            <ul className="space-y-3">
              {targets.slice(0, 4).map((t) => (
                <li key={t.id}><p className="text-sm font-semibold">{t.organization ?? t.name}</p><p className="text-xs text-ink-900/55">{[t.city, t.country].filter(Boolean).join(", ")} · {t.reasons[0]}</p></li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="✨ People you should know" icon={Users} href="/dashboard/connections" cta="All suggestions">
          {people.length === 0 ? <Muted>Suggestions appear as more schools join.</Muted> : (
            <ul className="space-y-3">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Avatar name={p.name ?? "?"} image={(p as { image?: string | null }).image} size={38} />
                  <div className="min-w-0 flex-1"><Link href={`/dashboard/people/${p.id}`} className="block truncate text-sm font-semibold hover:underline">{p.name}</Link><p className="truncate text-xs text-ink-900/55">{p.reasons[0] ?? p.organization}</p></div>
                  <form action={toggleFollow}><input type="hidden" name="userId" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Connect</SubmitButton></form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </>
  );
}
