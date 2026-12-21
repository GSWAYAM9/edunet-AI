import { ShieldCheck, Trash2 } from "lucide-react";
import { query } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { COUNTRIES } from "@/lib/countries";
import { Empty, Field, FormPanel, PageHeader, Stat, Tabs, fmtDate, fmtDateTime } from "@/components/ui";
import { LocalDateTimeInput } from "@/components/LocalDateTimeInput";
import { SubmitButton } from "@/components/SubmitButton";
import { addEvent, addExam, addTour, addTraining, addUniversity, adminApprove, adminDelete, setEnquiryStatus } from "./actions";

export const metadata = { title: "Admin – Principals Connect AI" };

const TABS = [
  { id: "overview", label: "Overview" }, { id: "enquiries", label: "Enquiries" }, { id: "exams", label: "Exams" },
  { id: "tours", label: "Tours" }, { id: "training", label: "Training" }, { id: "universities", label: "Universities" },
  { id: "events", label: "Events" }, { id: "moderation", label: "Moderation" }, { id: "users", label: "Users" },
];

function DeleteButton({ kind, id }: { kind: string; id: number }) {
  return (
    <form action={adminDelete}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <SubmitButton className="rounded p-1.5 text-ink-900/35 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></SubmitButton>
    </form>
  );
}

function Rows({ rows, kind, render }: { rows: { id: number }[]; kind: string; render: (r: never) => React.ReactNode }) {
  if (!rows.length) return <Empty title="Nothing published yet" hint="Use the form above to add the first one." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((r) => (
        <div key={r.id} className="flex items-start gap-3 p-4">
          <div className="min-w-0 flex-1 text-sm">{render(r as never)}</div>
          <DeleteButton kind={kind} id={r.id} />
        </div>
      ))}
    </div>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab: t } = await searchParams;
  const tab = TABS.some((x) => x.id === t) ? t! : "overview";

  return (
    <>
      <PageHeader icon={ShieldCheck} accent="bg-ink-900" title="Admin"
        subtitle="Publish real listings, follow up on enquiries and moderate what members post." />
      <Tabs base="/dashboard/admin" current={tab} tabs={TABS} />
      {tab === "overview" && <Overview />}
      {tab === "enquiries" && <Enquiries />}
      {tab === "exams" && <Exams />}
      {tab === "tours" && <Tours />}
      {tab === "training" && <Trainings />}
      {tab === "universities" && <Universities />}
      {tab === "events" && <Events />}
      {tab === "moderation" && <Moderation />}
      {tab === "users" && <Users />}
    </>
  );
}

async function Overview() {
  const [c] = await query<Record<string, number>>(
    `SELECT (SELECT count(*) FROM "user")::int AS users,
            (SELECT count(*) FROM "user" WHERE "createdAt" > now() - interval '7 days')::int AS new_users,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM vendor_listings)::int AS vendors,
            (SELECT count(*) FROM enquiries WHERE item_type IN ('tour','abroad') AND status='open')::int AS open_enquiries,
            (SELECT count(*) FROM exams)::int AS exams, (SELECT count(*) FROM tours)::int AS tours,
            (SELECT count(*) FROM trainings)::int AS trainings, (SELECT count(*) FROM universities)::int AS universities,
            (SELECT count(*) FROM events WHERE starts_at >= now())::int AS events`,
  );
  const roles = await query<{ role: string | null; n: number }>(`SELECT role, count(*)::int AS n FROM "user" GROUP BY role ORDER BY n DESC`);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Members" value={c.users} hint={`${c.new_users} joined this week`} />
        <Stat label="Open enquiries" value={c.open_enquiries} hint="Tours & abroad counselling" />
        <Stat label="Job vacancies" value={c.jobs} />
        <Stat label="Vendor listings" value={c.vendors} />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Exams" value={c.exams} /><Stat label="Tours" value={c.tours} /><Stat label="Trainings" value={c.trainings} />
        <Stat label="Universities" value={c.universities} /><Stat label="Upcoming events" value={c.events} />
      </div>
      <div className="card p-5">
        <p className="mb-2 text-sm font-semibold">Members by type</p>
        <div className="flex flex-wrap gap-2">{roles.map((r) => <span key={r.role ?? "none"} className="chip capitalize">{r.role ?? "not set"} · {r.n}</span>)}</div>
      </div>
    </div>
  );
}

async function Enquiries() {
  const rows = await query<{
    id: number; item_type: string; details: string | null; meta: Record<string, string>; status: string; created_at: string;
    item: string | null; name: string; email: string; phone: string | null; organization: string | null; city: string | null;
  }>(
    `SELECT e.id, e.item_type, e.details, e.meta, e.status, e.created_at,
            COALESCE(t.title, un.name) AS item, u.name, u.email, u.phone, u.organization, u.city
     FROM enquiries e JOIN "user" u ON u.id=e.user_id
     LEFT JOIN tours t ON e.item_type='tour' AND t.id=e.item_id
     LEFT JOIN universities un ON e.item_type='abroad' AND un.id=e.item_id
     WHERE e.item_type IN ('tour','abroad') ORDER BY (e.status='open') DESC, e.created_at DESC LIMIT 200`,
  );
  const regs = await query<{ item_type: string; title: string | null; name: string; email: string; organization: string | null; created_at: string }>(
    `SELECT r.item_type, COALESCE(x.title, tr.title, ev.title) AS title, u.name, u.email, u.organization, r.created_at
     FROM enrollments r JOIN "user" u ON u.id=r.user_id
     LEFT JOIN exams x ON r.item_type='exam' AND x.id=r.item_id
     LEFT JOIN trainings tr ON r.item_type='training' AND tr.id=r.item_id
     LEFT JOIN events ev ON r.item_type='event' AND ev.id=r.item_id
     ORDER BY r.created_at DESC LIMIT 200`,
  );
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 font-bold">Tour & abroad-study enquiries</h2>
        {rows.length === 0 ? <Empty title="No enquiries yet" /> : (
          <div className="card divide-y divide-ink-900/5">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-start gap-3 p-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.item_type === "tour" ? "Tour" : "Abroad counselling"}: {r.item ?? "(listing removed)"}</p>
                  <p className="text-ink-900/70">{r.name} · {r.organization ?? "—"}{r.city ? `, ${r.city}` : ""} · <a className="underline" href={`mailto:${r.email}`}>{r.email}</a>{r.phone ? ` · ${r.phone}` : ""}</p>
                  <p className="text-ink-900/60">{Object.entries(r.meta).map(([k, v]) => `${k.replace("_", " ")}: ${v}`).join(" · ")}</p>
                  {r.details && <p className="mt-1">{r.details}</p>}
                  <p className="mt-1 text-xs text-ink-900/45">{fmtDateTime(r.created_at)}</p>
                </div>
                <form action={setEnquiryStatus} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <select name="status" defaultValue={r.status} className="input w-auto py-1.5 text-xs">
                    {["open", "contacted", "closed"].map((x) => <option key={x}>{x}</option>)}
                  </select>
                  <SubmitButton className="btn-ghost btn-sm">Update</SubmitButton>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-3 font-bold">Exam registrations, course enrolments & event RSVPs</h2>
        {regs.length === 0 ? <Empty title="None yet" /> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
                <tr><th className="px-4 py-3">Type</th><th className="px-4 py-3">Listing</th><th className="px-4 py-3">Member</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Date</th></tr>
              </thead>
              <tbody className="divide-y divide-ink-900/5">
                {regs.map((r, i) => (
                  <tr key={i}><td className="px-4 py-2.5 capitalize">{r.item_type}</td><td className="px-4 py-2.5">{r.title ?? "(removed)"}</td>
                    <td className="px-4 py-2.5">{r.name}{r.organization ? ` · ${r.organization}` : ""}</td><td className="px-4 py-2.5">{r.email}</td><td className="px-4 py-2.5">{fmtDate(r.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

const linkField = <Field label="Official link" full><input name="link" type="url" className="input" placeholder="https://" /></Field>;

async function Exams() {
  const rows = await query<{ id: number; title: string; category: string; grades: string; organizer: string; exam_date: string | null; link: string | null }>(`SELECT id, title, category, grades, organizer, exam_date, link FROM exams ORDER BY exam_date NULLS LAST`);
  return (
    <>
      <FormPanel title="＋ Publish an exam, olympiad or scholarship" action={addExam} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Category *"><select name="category" required className="input">{["Space Science", "AI", "Mathematics", "Science", "Olympiad", "Scholarship"].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Organiser *"><input name="organizer" required className="input" /></Field>
        <Field label="From grade *"><input name="grade_min" type="number" min={1} max={12} required defaultValue={6} className="input" /></Field>
        <Field label="To grade *"><input name="grade_max" type="number" min={1} max={12} required defaultValue={10} className="input" /></Field>
        <Field label="Exam date"><input name="exam_date" type="date" className="input" /></Field>
        <Field label="Fee"><input name="fee" className="input" placeholder="e.g. ₹200 or Free" /></Field>
        <Field label="Mode"><select name="mode" className="input"><option value="">—</option>{["Online", "Offline", "Hybrid"].map((m) => <option key={m}>{m}</option>)}</select></Field>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="exam" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.category} · Grades {r.grades} · {r.organizer} · {fmtDate(r.exam_date)}{r.link ? " · link ✓" : ""}</p></>)} />
    </>
  );
}

async function Tours() {
  const rows = await query<{ id: number; title: string; destination: string; duration_days: number; price_per_student: string }>(`SELECT id, title, destination, duration_days, price_per_student FROM tours ORDER BY id DESC`);
  return (
    <>
      <FormPanel title="＋ Publish an educational tour" action={addTour} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Destination *"><input name="destination" required className="input" /></Field>
        <Field label="Region *"><select name="region" required className="input">{["USA", "India", "Europe", "Asia", "Exchange"].map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Duration (days) *"><input name="duration_days" type="number" min={1} required className="input" /></Field>
        <Field label="Price per student *"><input name="price_per_student" required className="input" /></Field>
        <Field label="Minimum group size"><input name="min_group" type="number" min={1} defaultValue={20} className="input" /></Field>
        <Field label="Grades"><input name="grades" className="input" placeholder="e.g. 7-12" /></Field>
        <Field label="Highlights *" full><input name="highlights" required className="input" /></Field>
        {linkField}
        <Field label="What's included *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="tour" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.destination} · {r.duration_days} days · {r.price_per_student}</p></>)} />
    </>
  );
}

async function Trainings() {
  const rows = await query<{ id: number; title: string; provider: string; audience: string; format: string }>(`SELECT id, title, provider, audience, format FROM trainings ORDER BY id DESC`);
  return (
    <>
      <FormPanel title="＋ Publish a training course" action={addTraining} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Provider *"><input name="provider" required className="input" /></Field>
        <Field label="For *"><select name="audience" required className="input">{["Principals", "Teachers", "Admin staff"].map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Format *"><select name="format" required className="input">{["Online", "In-person", "Hybrid"].map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Duration *"><input name="duration" required className="input" placeholder="e.g. 4 weeks" /></Field>
        <Field label="Price"><input name="price" className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="certification" defaultChecked className="h-4 w-4 accent-ink-900" /> Certificate on completion</label>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="training" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.provider} · {r.audience} · {r.format}</p></>)} />
    </>
  );
}

async function Universities() {
  const rows = await query<{ id: number; name: string; country: string; programs: string }>(`SELECT id, name, country, programs FROM universities ORDER BY name`);
  return (
    <>
      <FormPanel title="＋ Add a university" action={addUniversity} submit="Add" open={!rows.length}>
        <Field label="University *" full><input name="name" required className="input" /></Field>
        <Field label="Country *"><select name="country" required className="input">{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Programmes *"><input name="programs" required className="input" placeholder="e.g. Engineering, Medicine" /></Field>
        <Field label="Intakes"><input name="intake" className="input" placeholder="e.g. September, January" /></Field>
        <Field label="Tuition"><input name="tuition" className="input" /></Field>
        <Field label="Ranking"><input name="ranking" className="input" /></Field>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="university" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.name}</p><p className="text-ink-900/60">{r.country} · {r.programs}</p></>)} />
    </>
  );
}

async function Events() {
  const rows = await query<{ id: number; title: string; kind: string; starts_at: string; location: string }>(`SELECT id, title, kind, starts_at, location FROM events ORDER BY starts_at DESC LIMIT 200`);
  return (
    <>
      <FormPanel title="＋ Publish an official event" action={addEvent} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Type *"><select name="kind" required className="input">{["Conference", "Webinar", "Workshop"].map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Date & time *"><LocalDateTimeInput name="starts_at" required /></Field>
        <Field label="Location *"><input name="location" required className="input" placeholder="City or “Online”" /></Field>
        <Field label="Organiser *"><input name="organizer" required defaultValue="Principals Connect AI" className="input" /></Field>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="event" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.kind} · {r.location} · {fmtDateTime(r.starts_at)}</p></>)} />
    </>
  );
}

async function ReviewQueue() {
  const items = await query<{ kind: string; id: number; title: string; reason: string | null; who: string | null; created_at: string }>(
    `SELECT * FROM (
       SELECT 'post' AS kind, p.id, left(p.content, 200) AS title, p.mod_reason AS reason, u.email AS who, p.created_at FROM posts p LEFT JOIN "user" u ON u.id=p.user_id WHERE p.moderation <> 'ok'
       UNION ALL SELECT 'job', j.id, j.title || ' · ' || j.school_name, j.mod_reason, u.email, j.created_at FROM jobs j LEFT JOIN "user" u ON u.id=j.posted_by WHERE j.moderation <> 'ok'
       UNION ALL SELECT 'vendor', v.id, v.title || ' · ' || v.company, v.mod_reason, u.email, v.created_at FROM vendor_listings v LEFT JOIN "user" u ON u.id=v.user_id WHERE v.moderation <> 'ok'
       UNION ALL SELECT 'partnership', p.id, p.school_name || ' · ' || p.kind, p.mod_reason, u.email, p.created_at FROM partnerships p LEFT JOIN "user" u ON u.id=p.user_id WHERE p.moderation <> 'ok'
       UNION ALL SELECT 'event', e.id, e.title, e.mod_reason, u.email, e.created_at FROM events e LEFT JOIN "user" u ON u.id=e.user_id WHERE e.moderation <> 'ok'
       UNION ALL SELECT 'requirement', r.id, r.title, r.mod_reason, u.email, r.created_at FROM school_requirements r LEFT JOIN "user" u ON u.id=r.user_id WHERE r.moderation <> 'ok'
       UNION ALL SELECT 'offer', o.id, o.title, o.mod_reason, u.email, o.created_at FROM vendor_offers o LEFT JOIN "user" u ON u.id=o.user_id WHERE o.moderation <> 'ok'
       UNION ALL SELECT 'free', f.id, f.title, f.mod_reason, u.email, f.created_at FROM free_items f LEFT JOIN "user" u ON u.id=f.user_id WHERE f.moderation <> 'ok'
     ) q ORDER BY created_at DESC LIMIT 200`);
  if (!items.length) return <Empty title="Nothing waiting for review" hint="Content the Moderation AI holds back appears here for you to approve or remove." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {items.map((i) => (
        <div key={`${i.kind}-${i.id}`} className="flex flex-wrap items-start gap-3 p-4">
          <div className="min-w-0 flex-1 text-sm">
            <p><span className="chip mr-2 capitalize">{i.kind}</span><span className="font-semibold">{i.title}</span></p>
            <p className="mt-1 text-ink-900/60">{i.who ?? "—"} · {fmtDateTime(i.created_at)} · <span className="text-amber-800">{i.reason ?? "Held for review"}</span></p>
          </div>
          <form action={adminApprove}><input type="hidden" name="kind" value={i.kind} /><input type="hidden" name="id" value={i.id} /><SubmitButton className="btn-primary btn-sm">Approve</SubmitButton></form>
          <DeleteButton kind={i.kind} id={i.id} />
        </div>
      ))}
    </div>
  );
}

async function SuspiciousAccounts() {
  const rows = await query<{ id: string; name: string; email: string; role: string | null; created_at: string; blocked: number; flagged: number; cold_msgs: number; last_reason: string | null }>(
    `SELECT u.id, u.name, u.email, u.role, u."createdAt" AS created_at,
            count(*) FILTER (WHERE m.status='blocked' AND m.created_at > now() - interval '30 days')::int AS blocked,
            count(*) FILTER (WHERE m.status='flagged' AND m.created_at > now() - interval '30 days')::int AS flagged,
            (SELECT count(*) FROM messages x WHERE x.sender_id=u.id AND x.created_at > now() - interval '24 hours'
               AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=x.receiver_id AND f.following_id=u.id))::int AS cold_msgs,
            (SELECT reason FROM moderation_events z WHERE z.user_id=u.id ORDER BY created_at DESC LIMIT 1) AS last_reason
     FROM "user" u LEFT JOIN moderation_events m ON m.user_id=u.id
     GROUP BY u.id
     HAVING count(*) FILTER (WHERE m.status='blocked' AND m.created_at > now() - interval '30 days') >= 1
         OR count(*) FILTER (WHERE m.status='flagged' AND m.created_at > now() - interval '30 days') >= 3
         OR (SELECT count(*) FROM messages x WHERE x.sender_id=u.id AND x.created_at > now() - interval '24 hours'
               AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=x.receiver_id AND f.following_id=u.id)) >= 15
     ORDER BY blocked DESC, flagged DESC LIMIT 100`);
  if (!rows.length) return <Empty title="No suspicious accounts" hint="Accounts with blocked posts, repeated flags or mass cold messaging appear here." />;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
          <tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Blocked (30d)</th><th className="px-4 py-3">Flagged (30d)</th><th className="px-4 py-3">Cold messages (24h)</th><th className="px-4 py-3">Latest reason</th><th className="px-4 py-3">Joined</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5">
          {rows.map((r) => (
            <tr key={r.id}><td className="px-4 py-2.5"><p className="font-medium">{r.name}</p><p className="text-xs text-ink-900/55">{r.email}</p></td>
              <td className="px-4 py-2.5 capitalize">{r.role ?? "—"}</td><td className="px-4 py-2.5">{r.blocked}</td><td className="px-4 py-2.5">{r.flagged}</td>
              <td className="px-4 py-2.5">{r.cold_msgs}</td><td className="px-4 py-2.5">{r.last_reason ?? "—"}</td><td className="px-4 py-2.5">{fmtDate(r.created_at)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Moderation() {
  const [jobs, vendors, partnerships, posts] = await Promise.all([
    query<{ id: number; title: string; school_name: string; who: string | null }>(`SELECT j.id, j.title, j.school_name, u.email AS who FROM jobs j LEFT JOIN "user" u ON u.id=j.posted_by ORDER BY j.created_at DESC LIMIT 100`),
    query<{ id: number; title: string; company: string; who: string | null }>(`SELECT v.id, v.title, v.company, u.email AS who FROM vendor_listings v LEFT JOIN "user" u ON u.id=v.user_id ORDER BY v.created_at DESC LIMIT 100`),
    query<{ id: number; school_name: string; kind: string; who: string | null }>(`SELECT p.id, p.school_name, p.kind, u.email AS who FROM partnerships p LEFT JOIN "user" u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100`),
    query<{ id: number; content: string; who: string }>(`SELECT p.id, p.content, u.email AS who FROM posts p JOIN "user" u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100`),
  ]);
  return (
    <div className="space-y-8">
      <section><h2 className="mb-1 font-bold">🛡️ Held by the Content Moderation AI</h2><p className="mb-3 text-sm text-ink-900/55">Only the author can see these until you approve them.</p><ReviewQueue /></section>
      <section><h2 className="mb-1 font-bold">Suspicious accounts</h2><p className="mb-3 text-sm text-ink-900/55">Blocked content, repeated flags, or messaging many people who don&apos;t follow them.</p><SuspiciousAccounts /></section>
      <section><h2 className="mb-3 font-bold">Job vacancies</h2><Rows rows={jobs} kind="job" render={(r: (typeof jobs)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.school_name} · {r.who ?? "—"}</p></>)} /></section>
      <section><h2 className="mb-3 font-bold">Vendor listings</h2><Rows rows={vendors} kind="vendor" render={(r: (typeof vendors)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.company} · {r.who ?? "—"}</p></>)} /></section>
      <section><h2 className="mb-3 font-bold">Partnership posts</h2><Rows rows={partnerships} kind="partnership" render={(r: (typeof partnerships)[number]) => (<><p className="font-semibold">{r.school_name}</p><p className="text-ink-900/60">{r.kind} · {r.who ?? "—"}</p></>)} /></section>
      <section><h2 className="mb-3 font-bold">Network posts</h2><Rows rows={posts} kind="post" render={(r: (typeof posts)[number]) => (<><p className="line-clamp-2">{r.content}</p><p className="text-ink-900/60">{r.who}</p></>)} /></section>
    </div>
  );
}

async function Users() {
  const rows = await query<{ id: string; name: string; email: string; role: string | null; organization: string | null; city: string | null; country: string | null; createdAt: string }>(
    `SELECT id, name, email, role, organization, city, country, "createdAt" FROM "user" ORDER BY "createdAt" DESC LIMIT 500`);
  if (!rows.length) return <Empty title="No members yet" />;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
          <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Organisation</th><th className="px-4 py-3">Location</th><th className="px-4 py-3">Joined</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5">
          {rows.map((u) => (
            <tr key={u.id}><td className="px-4 py-2.5 font-medium">{u.name}</td><td className="px-4 py-2.5">{u.email}</td><td className="px-4 py-2.5 capitalize">{u.role ?? "—"}</td>
              <td className="px-4 py-2.5">{u.organization ?? "—"}</td><td className="px-4 py-2.5">{[u.city, u.country].filter(Boolean).join(", ") || "—"}</td><td className="px-4 py-2.5">{fmtDate(u.createdAt)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
