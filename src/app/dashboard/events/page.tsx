import { CalendarDays, MapPin } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, Field, FilterBar, FormPanel, PageHeader, fmtDateTime, fmtDay, fmtMon } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { LocalDateTimeInput } from "@/components/LocalDateTimeInput";
import { hostEvent, toggleEnrollment } from "../actions";

export const metadata = { title: "Education Events – Principals Connect AI" };
const KINDS = ["Conference", "Webinar", "Workshop"];

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const params: unknown[] = [u.id];
  let extra = "";
  if (sp.kind) { params.push(sp.kind); extra = ` AND e.kind = $2`; }
  const events = await query<{ id: number; title: string; kind: string; starts_at: string; location: string; organizer: string; description: string; link: string | null; going: boolean; attendees: number }>(
    `SELECT e.*, EXISTS (SELECT 1 FROM enrollments r WHERE r.user_id=$1 AND r.item_type='event' AND r.item_id=e.id) AS going,
            (SELECT count(*) FROM enrollments r WHERE r.item_type='event' AND r.item_id=e.id)::int AS attendees
     FROM events e WHERE e.starts_at >= now() - interval '1 day' AND (e.moderation='ok' OR e.user_id=$1)${extra} ORDER BY e.starts_at`, params);

  return (
    <>
      <PageHeader icon={CalendarDays} accent="bg-blue-600" title="Education Events"
        subtitle="Conferences, webinars and workshops for the global education community." />
      <FormPanel title="＋ Host an event" action={hostEvent} submit="Publish event">
        <Field label="Title *"><input name="title" required className="input" /></Field>
        <Field label="Type *"><select name="kind" required className="input">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Date & time *"><LocalDateTimeInput name="starts_at" required /></Field>
        <Field label="Location *"><input name="location" required className="input" placeholder="City or “Online”" /></Field>
        <Field label="Organiser *" full><input name="organizer" required defaultValue={u.organization ?? u.name} className="input" /></Field>
        <Field label="Description *" full><textarea name="description" required className="input min-h-24" /></Field>
      </FormPanel>
      <FilterBar>
        <select name="kind" defaultValue={sp.kind ?? ""} className="input w-auto"><option value="">All events</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
      </FilterBar>
      {events.length === 0 ? <Empty title="No upcoming events" hint="Host one with “Host an event”, or check back soon." /> : (
        <div className="space-y-4">
          {events.map((e) => {
            const d = new Date(e.starts_at);
            return (
              <article key={e.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-ink-900 text-center text-white">
                  <div><p className="h-display text-2xl font-semibold leading-none">{fmtDay(d)}</p><p className="mt-1 text-xs uppercase tracking-wider text-gold-400">{fmtMon(d)}</p></div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap gap-1.5"><span className="chip">{e.kind}</span><span className="chip"><MapPin size={12} />{e.location}</span><span className="chip">{e.attendees} going</span></div>
                  <h3 className="mt-2 font-bold">{e.title}</h3>
                  <p className="text-sm text-ink-900/55">{e.organizer} · {fmtDateTime(e.starts_at)}</p>
                  <p className="mt-1 text-sm text-ink-900/70">{e.description}</p>
                  {e.link && <a href={e.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Official website →</a>}
                </div>
                <form action={toggleEnrollment}>
                  <input type="hidden" name="item_type" value="event" /><input type="hidden" name="item_id" value={e.id} />
                  <SubmitButton className={e.going ? "btn-ghost" : "btn-primary"}>{e.going ? "✓ Going" : "RSVP"}</SubmitButton>
                </form>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
