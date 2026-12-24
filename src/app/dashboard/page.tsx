import Link from "next/link";
import { ArrowRight, Briefcase, CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, Megaphone, Sparkles, Trophy, Users } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { educationFor, jobsMatchingMember, marketingTargets, suggestConnections, vendorCategories } from "@/lib/matching";
import { Avatar, Stat, TZ, fmtDate, fmtDateTime, fmtDay, fmtMon } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleFollow } from "./actions";
import { HomeProfileCard } from "@/components/profile/HomeProfileCard";

export const metadata = { title: "Home – Principals Connect AI" };

type U = Awaited<ReturnType<typeof requireUser>>;

function Card({ title, icon: Icon, href, cta, children }: { title: string; icon: typeof Sparkles; href?: string; cta?: string; children: React.ReactNode }) {
  return (
    <div className="card flex flex-col p-5">
      <h3 className="mb-4 flex items-center gap-2 font-semibold"><Icon size={16} /> {title}</h3>
      <div className="flex-1">{children}</div>
      {href && <Link href={href} className="mt-4 inline-flex text-sm font-semibold text-ink-700 hover:underline">{cta ?? "See all"} →</Link>}
    </div>
  );
}
const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-ink-900/55">{children}</p>;

export default async function Home() {
  const u = await requireUser();
  const kind = u.role === "teacher" ? "teacher" : u.role === "vendor" ? "vendor" : "principal";
  const first = u.name.split(" ")[0];
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const placeholder = {
    principal: "e.g. Find an experienced mathematics teacher for my CBSE school",
    teacher: "e.g. Which training would help me move into a coordinator role?",
    vendor: "e.g. Which schools need smart classroom equipment right now?",
  }[kind];
  const quick = {
    principal: [["Post a Job", "/dashboard/jobs/post"], ["Post a requirement", "/dashboard/requirements"], ["Start a Post", "/dashboard/network"]],
    teacher: [["Jobs that match you", "/dashboard/jobs/matches"], ["Ask MyTuty", "/dashboard/ai-teacher"], ["Start a Post", "/dashboard/network"]],
    vendor: [["School requirements", "/dashboard/requirements"], ["Create an offer", "/dashboard/vendor/offers"], ["Reach schools", "/dashboard/vendor/marketing"]],
  }[kind];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-24"><HomeProfileCard u={u} /></aside>
      <div className="min-w-0 space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-ink-900 p-7 text-white sm:p-9">
        <div className="grain absolute inset-0" />
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative">
          <p className="text-sm text-white/60">{greet},</p>
          <h1 className="h-display mt-1 text-3xl font-semibold sm:text-4xl">{first} 👋</h1>
          <form action="/dashboard/assistant" className="mt-6 flex max-w-2xl items-center gap-2 rounded-full bg-white p-1.5 pl-5">
            <Sparkles size={18} className="shrink-0 text-gold-600" />
            <input name="q" required placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-900/40" />
            <button className="btn-gold">Ask AI <ArrowRight size={15} /></button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">
            {quick.map(([l, h]) => <Link key={h} href={h} className="rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/10">{l}</Link>)}
          </div>
        </div>
      </section>
      {kind === "vendor" ? <VendorHome u={u} /> : <MemberHome u={u} kind={kind} />}
      </div>
    </div>
  );
}

async function MemberHome({ u, kind }: { u: U; kind: "principal" | "teacher" }) {
  const [c, jobs, people, edu, apps, plans] = await Promise.all([
    queryOne<{ following: number; followers: number; applications: number; posted: number; applicants: number; quotes: number; unread: number }>(
      `SELECT (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following,
              (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers,
              (SELECT count(*) FROM job_applications WHERE user_id=$1)::int AS applications,
              (SELECT count(*) FROM jobs WHERE posted_by=$1)::int AS posted,
              (SELECT count(*) FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE j.posted_by=$1)::int AS applicants,
              (SELECT count(*) FROM requirement_quotes q JOIN school_requirements r ON r.id=q.requirement_id WHERE r.user_id=$1)::int AS quotes,
              (SELECT count(*) FROM messages WHERE receiver_id=$1 AND NOT read)::int AS unread`, [u.id]),
    jobsMatchingMember(u, 4),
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
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Connections" value={c?.following ?? 0} hint={`${c?.followers ?? 0} followers`} />
        {kind === "principal" ? (
          <>
            <Stat label="Job posts" value={c?.posted ?? 0} hint={`${c?.applicants ?? 0} applicants`} />
            <Stat label="Quotations received" value={c?.quotes ?? 0} hint="On your requirements" />
          </>
        ) : (
          <>
            <Stat label="My applications" value={c?.applications ?? 0} />
            <Stat label="Matching jobs" value={jobs.length} hint="On this network" />
          </>
        )}
        <Stat label="Unread messages" value={c?.unread ?? 0} />
      </section>

      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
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

      <section className="grid gap-6 md:grid-cols-2">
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
  const [c, reqs, targets, people] = await Promise.all([
    queryOne<{ products: number; offers: number; quotes: number; accepted: number; leads: number; claims: number; unread: number }>(
      `SELECT (SELECT count(*) FROM vendor_listings WHERE user_id=$1)::int AS products,
              (SELECT count(*) FROM vendor_offers WHERE user_id=$1)::int AS offers,
              (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1)::int AS quotes,
              (SELECT count(*) FROM requirement_quotes WHERE vendor_id=$1 AND status='accepted')::int AS accepted,
              (SELECT count(*) FROM enquiries e JOIN vendor_listings v ON v.id=e.item_id WHERE e.item_type='quote' AND v.user_id=$1)::int AS leads,
              (SELECT count(*) FROM free_item_claims cl JOIN free_items i ON i.id=cl.item_id WHERE i.user_id=$1 AND cl.status='requested')::int AS claims,
              (SELECT count(*) FROM messages WHERE receiver_id=$1 AND NOT read)::int AS unread`, [u.id]),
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
        <p className="rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900">
          Add your category in <Link href="/dashboard/profile" className="font-semibold underline">Company Profile</Link> and list a product so the AI can match you to schools.
        </p>
      )}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Products & offers" value={(c?.products ?? 0) + (c?.offers ?? 0)} hint={`${c?.products ?? 0} products · ${c?.offers ?? 0} offers`} />
        <Stat label="Quotations sent" value={c?.quotes ?? 0} hint={`${c?.accepted ?? 0} accepted`} />
        <Stat label="Leads" value={(c?.leads ?? 0) + (c?.claims ?? 0)} hint={`${c?.claims ?? 0} free-item requests waiting`} />
        <Stat label="Unread messages" value={c?.unread ?? 0} />
      </section>
      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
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
