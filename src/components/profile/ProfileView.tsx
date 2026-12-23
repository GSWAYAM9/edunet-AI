import Link from "next/link";
import { Briefcase, GraduationCap, MapPin, MessageSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleFollow } from "@/app/dashboard/actions";
import { deleteEducation, deleteExperience, saveEducation, saveExperience } from "@/app/dashboard/profile/actions";
import { PhotoUploader } from "./PhotoUploader";
import { AboutEditor } from "./AboutEditor";

type Member = {
  id: string; name: string; email: string; image: string | null; role: string | null; designation: string | null; organization: string | null;
  city: string | null; country: string | null; board: string | null; schoolType: string | null; experienceYears: number | null;
  studentStrength: number | null; vendorCategory: string | null; website: string | null; bio: string | null; phone: string | null;
};
type Exp = { id: number; school: string; role: string; location: string | null; start_year: number | null; end_year: number | null; current: boolean; description: string | null };
type Edu = { id: number; institution: string; degree: string | null; field: string | null; start_year: number | null; end_year: number | null };

const ROLE_LABEL: Record<string, string> = { principal: "School leader", school: "School / institution", teacher: "Teacher", vendor: "Vendor" };
const thisYear = new Date().getFullYear();

function span(start: number | null, end: number | null, current: boolean) {
  if (!start && !end) return current ? "Present" : "";
  const to = current ? thisYear : end;
  const yrs = start && to ? to - start : null;
  return `${start ?? "?"} – ${current ? "Present" : end ?? "?"}${yrs !== null ? ` · ${yrs < 1 ? "less than a year" : `${yrs} yr${yrs === 1 ? "" : "s"}`}` : ""}`;
}

export async function ProfileView({ userId, viewerId, preview = false }: { userId: string; viewerId: string; preview?: boolean }) {
  const own = userId === viewerId && !preview;
  const self = userId === viewerId;
  const [m, stats, exp, edu] = await Promise.all([
    queryOne<Member>(`SELECT id, name, email, image, role, designation, organization, city, country, board, "schoolType", "experienceYears", "studentStrength", "vendorCategory", website, bio, phone FROM "user" WHERE id=$1`, [userId]),
    queryOne<{ connections: number; followers: number; following: number; contacts: number; i_follow: boolean }>(
      `SELECT (SELECT count(*) FROM follows a JOIN follows b ON b.follower_id=a.following_id AND b.following_id=a.follower_id WHERE a.follower_id=$1)::int AS connections,
              (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers,
              (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following,
              (SELECT count(DISTINCT CASE WHEN sender_id=$1 THEN receiver_id ELSE sender_id END) FROM messages WHERE sender_id=$1 OR receiver_id=$1)::int AS contacts,
              EXISTS (SELECT 1 FROM follows WHERE follower_id=$2 AND following_id=$1) AS i_follow`, [userId, viewerId]),
    query<Exp>(`SELECT * FROM profile_experience WHERE user_id=$1 ORDER BY current DESC, COALESCE(end_year, 9999) DESC, start_year DESC NULLS LAST, id DESC`, [userId]),
    query<Edu>(`SELECT * FROM profile_education WHERE user_id=$1 ORDER BY COALESCE(end_year, 9999) DESC, start_year DESC NULLS LAST, id DESC`, [userId]),
  ]);
  if (!m) return null;
  const isOrg = m.role === "vendor" || m.role === "school";
  const headline = [m.designation, m.organization].filter(Boolean).join(m.role === "vendor" ? " · " : " at ");
  const prevSchools = exp.filter((e) => !e.current).length;
  const statItems: [string, string | number][] = [
    ...(!isOrg || m.experienceYears ? [["Experience", m.experienceYears ? `${m.experienceYears} yrs` : "—"] as [string, string]] : []),
    ["Connections", stats?.connections ?? 0],
    ["Contacts", stats?.contacts ?? 0],
    ["Followers", stats?.followers ?? 0],
    ...(m.role !== "vendor" ? [["Previous schools", prevSchools] as [string, number]] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header: photo/logo, name, position, AI description, stats */}
      <section className="card overflow-hidden">
        <div className="relative h-32 bg-ink-900 sm:h-40">
          <div className="grain absolute inset-0" />
          <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-gold-500/25 blur-3xl" />
        </div>
        <div className="px-6 pb-6 sm:px-8">
          <div className="relative z-10 -mt-16 flex flex-wrap items-end justify-between gap-4">
            {own ? <PhotoUploader name={m.name} image={m.image} isLogo={isOrg} /> : (
              <span className="rounded-full ring-4 ring-white"><Avatar name={m.name} image={m.image} size={128} /></span>
            )}
            {!self && (
              <div className="flex gap-2 pb-1">
                <form action={toggleFollow}><input type="hidden" name="userId" value={m.id} /><SubmitButton className={stats?.i_follow ? "btn-ghost" : "btn-primary"}>{stats?.i_follow ? "Following" : "Connect"}</SubmitButton></form>
                <Link href={`/dashboard/network?tab=messages&with=${m.id}`} className="btn-ghost"><MessageSquare size={15} /> Message</Link>
              </div>
            )}
          </div>
          <h1 className="h-display mt-4 text-3xl font-semibold">{m.name}</h1>
          {headline && <p className="mt-1 text-[1.05rem] text-ink-900/80">{headline}</p>}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-900/55">
            {(m.city || m.country) && <span className="inline-flex items-center gap-1"><MapPin size={14} /> {[m.city, m.country].filter(Boolean).join(", ")}</span>}
            {m.role && <span className="chip">{ROLE_LABEL[m.role] ?? m.role}</span>}
            {m.board && m.role !== "vendor" && <span className="chip">{m.board}</span>}
            {m.vendorCategory && <span className="chip">{m.vendorCategory}</span>}
            {m.studentStrength ? <span>{m.studentStrength.toLocaleString("en-IN")} students</span> : null}
            {m.website && <a href={m.website} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-ink-700 hover:underline">{m.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a>}
          </p>
          {m.bio ? <p className="mt-4 max-w-3xl whitespace-pre-line text-[0.95rem] leading-relaxed text-ink-900/80">{m.bio}</p>
            : own ? <p className="mt-4 text-sm text-ink-900/50">No description yet. Use <b>Write with AI</b> below to create one from your profile.</p> : null}
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {statItems.map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-paper px-4 py-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-900/50">{k}</dt>
                <dd className="mt-0.5 text-xl font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          {own && (
            <p className="mt-3 text-xs text-ink-900/45">
              Connections are members you follow who follow you back · Contacts are members you&apos;ve exchanged messages with ·{" "}
              <Link href={`/dashboard/people/${m.id}`} className="font-semibold text-ink-700 hover:underline">See how others see your profile</Link>
            </p>
          )}
        </div>
      </section>

      {own && (
        <Card title="About" icon={Pencil} hint="AI-written description shown under your name">
          <AboutEditor initial={m.bio ?? ""} />
        </Card>
      )}

      <Card title={m.role === "vendor" ? "Experience" : "Job experience"} icon={Briefcase} hint={m.role === "vendor" ? undefined : "Current and previous schools"}>
        {exp.length === 0 && <p className="text-sm text-ink-900/55">{own ? "Add your current role and previous schools." : "No experience added yet."}</p>}
        <ul className="divide-y divide-ink-900/5">
          {exp.map((e) => (
            <li key={e.id} className="flex gap-4 py-4 first:pt-0">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-paper text-lg font-bold text-ink-700">{e.school.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{e.role}{e.current && <span className="chip ml-2 bg-gold-300/30 text-xs">Current</span>}</p>
                <p className="text-sm text-ink-900/75">{e.school}</p>
                <p className="text-xs text-ink-900/50">{[span(e.start_year, e.end_year, e.current), e.location].filter(Boolean).join(" · ")}</p>
                {e.description && <p className="mt-2 whitespace-pre-line text-sm text-ink-900/75">{e.description}</p>}
                {own && (
                  <div className="mt-2 flex flex-wrap items-start gap-2">
                    <details className="w-full sm:w-auto">
                      <summary className="btn-ghost btn-sm w-fit cursor-pointer list-none"><Pencil size={12} /> Edit</summary>
                      <ExperienceForm e={e} />
                    </details>
                    <form action={deleteExperience}><input type="hidden" name="id" value={e.id} /><SubmitButton className="btn-ghost btn-sm"><Trash2 size={12} /> Remove</SubmitButton></form>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        {own && (
          <details className="mt-2" open={exp.length === 0}>
            <summary className="btn-ghost btn-sm w-fit cursor-pointer list-none"><Plus size={13} /> Add position</summary>
            <ExperienceForm />
          </details>
        )}
      </Card>

      {m.role !== "vendor" || edu.length > 0 || own ? (
        <Card title="Education" icon={GraduationCap}>
          {edu.length === 0 && <p className="text-sm text-ink-900/55">{own ? "Add your degrees and teacher-training qualifications (B.Ed., M.Ed., etc.)." : "No education added yet."}</p>}
          <ul className="divide-y divide-ink-900/5">
            {edu.map((e) => (
              <li key={e.id} className="flex gap-4 py-4 first:pt-0">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-paper text-ink-700"><GraduationCap size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{e.institution}</p>
                  <p className="text-sm text-ink-900/75">{[e.degree, e.field].filter(Boolean).join(", ")}</p>
                  {(e.start_year || e.end_year) && <p className="text-xs text-ink-900/50">{e.start_year ?? ""}{e.start_year && e.end_year ? " – " : ""}{e.end_year ?? ""}</p>}
                  {own && (
                    <div className="mt-2 flex flex-wrap items-start gap-2">
                      <details className="w-full sm:w-auto">
                        <summary className="btn-ghost btn-sm w-fit cursor-pointer list-none"><Pencil size={12} /> Edit</summary>
                        <EducationForm e={e} />
                      </details>
                      <form action={deleteEducation}><input type="hidden" name="id" value={e.id} /><SubmitButton className="btn-ghost btn-sm"><Trash2 size={12} /> Remove</SubmitButton></form>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {own && (
            <details className="mt-2" open={edu.length === 0}>
              <summary className="btn-ghost btn-sm w-fit cursor-pointer list-none"><Plus size={13} /> Add education</summary>
              <EducationForm />
            </details>
          )}
        </Card>
      ) : null}
    </div>
  );
}

function Card({ title, icon: Icon, hint, children }: { title: string; icon: typeof Briefcase; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6 sm:p-8">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Icon size={18} /> {title}</h2>
      {hint && <p className="mb-4 text-xs text-ink-900/50">{hint}</p>}
      <div className={hint ? "" : "mt-4"}>{children}</div>
    </section>
  );
}

const years = Array.from({ length: thisYear - 1959 + 1 }, (_, i) => thisYear + 1 - i);
function YearSelect({ name, value, placeholder }: { name: string; value: number | null | undefined; placeholder: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="input">
      <option value="">{placeholder}</option>
      {years.map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
  );
}

function ExperienceForm({ e }: { e?: Exp }) {
  return (
    <form action={saveExperience} className="mt-3 grid gap-3 rounded-2xl bg-paper p-4 sm:grid-cols-2">
      {e && <input type="hidden" name="id" value={e.id} />}
      <label className="block"><span className="label">Role / position *</span><input name="role" required maxLength={100} defaultValue={e?.role} className="input" placeholder="e.g. Principal" /></label>
      <label className="block"><span className="label">School / organisation *</span><input name="school" required maxLength={140} defaultValue={e?.school} className="input" placeholder="e.g. Delhi Public School, Noida" /></label>
      <label className="block"><span className="label">Location</span><input name="location" maxLength={100} defaultValue={e?.location ?? ""} className="input" placeholder="City, country" /></label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="current" defaultChecked={e?.current} className="h-4 w-4 accent-ink-900" /> I currently work here</label>
      <label className="block"><span className="label">From</span><YearSelect name="start_year" value={e?.start_year} placeholder="Start year" /></label>
      <label className="block"><span className="label">To</span><YearSelect name="end_year" value={e?.end_year} placeholder="End year (blank if current)" /></label>
      <label className="block sm:col-span-2"><span className="label">What you did</span><textarea name="description" maxLength={600} defaultValue={e?.description ?? ""} className="input min-h-20" placeholder="Responsibilities and achievements, e.g. led CBSE affiliation, grew enrolment, introduced STEM labs…" /></label>
      <div className="sm:col-span-2"><SubmitButton>{e ? "Save changes" : "Add position"}</SubmitButton></div>
    </form>
  );
}

function EducationForm({ e }: { e?: Edu }) {
  return (
    <form action={saveEducation} className="mt-3 grid gap-3 rounded-2xl bg-paper p-4 sm:grid-cols-2">
      {e && <input type="hidden" name="id" value={e.id} />}
      <label className="block sm:col-span-2"><span className="label">University / college *</span><input name="institution" required maxLength={160} defaultValue={e?.institution} className="input" placeholder="e.g. University of Delhi" /></label>
      <label className="block"><span className="label">Degree</span><input name="degree" maxLength={100} defaultValue={e?.degree ?? ""} className="input" placeholder="e.g. M.Ed., B.Ed., M.Sc., Ph.D." /></label>
      <label className="block"><span className="label">Field of study</span><input name="field" maxLength={100} defaultValue={e?.field ?? ""} className="input" placeholder="e.g. Educational Leadership" /></label>
      <label className="block"><span className="label">From</span><YearSelect name="start_year" value={e?.start_year} placeholder="Start year" /></label>
      <label className="block"><span className="label">To</span><YearSelect name="end_year" value={e?.end_year} placeholder="End year" /></label>
      <div className="sm:col-span-2"><SubmitButton>{e ? "Save changes" : "Add education"}</SubmitButton></div>
    </form>
  );
}
