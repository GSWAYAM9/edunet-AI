import Link from "next/link";
import { Briefcase, Home, MapPin, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/session";
import { jobsMatchingMember, subjectsIn, isSchoolSide } from "@/lib/matching";
import { GLOBAL_COUNTRIES } from "@/lib/global-jobs";
import { Empty, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { applyJob } from "../../actions";
import { LiveMatches } from "./LiveMatches";

export const metadata = { title: "Jobs That Match You – Principals Connect AI" };

export default async function JobMatchesPage() {
  const u = await requireUser();
  if (u.role === "vendor") {
    return <Empty title="Job matching is for principals and teachers" hint="Vendors can browse the Global Job Portal from More." />;
  }
  const matches = await jobsMatchingMember(u);
  const subject = subjectsIn(u.designation, u.bio, u.interests)[0] ?? "";
  const category = u.role === "teacher" ? "teacher" : "principal";
  const country = GLOBAL_COUNTRIES.includes(u.country ?? "") ? u.country! : "India";
  const profileGaps = [!u.board && "board", !u.experienceYears && "experience", !subject && u.role === "teacher" && "subject (in designation or bio)", !u.city && "city"].filter(Boolean);

  return (
    <>
      <PageHeader icon={Sparkles} accent="bg-indigo-500" title="Jobs That Match You"
        subtitle="The Job Matching AI ranks vacancies against your role, subject, board, location and experience, and explains every match." />
      {profileGaps.length > 0 && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900">
          Add your {profileGaps.join(", ")} in <Link href="/dashboard/profile" className="font-semibold underline">Profile</Link> for sharper matches.
        </p>
      )}

      <h2 className="mb-3 flex items-center gap-2 font-bold"><Briefcase size={17} /> On this network</h2>
      {matches.length === 0 ? (
        <Empty title="No matching vacancies on the network yet" hint="You'll get a notification as soon as a school posts one that fits you." />
      ) : (
        <div className="space-y-3">
          {matches.map((j) => (
            <article key={j.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-bold">{j.title}</h3>
                  <p className="text-sm text-ink-900/60">{j.school_name}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-bold ${j.score >= 70 ? "bg-emerald-50 text-emerald-700" : "bg-paper-2 text-ink-900/70"}`}>{j.score}% match</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="chip"><MapPin size={12} /> {[j.city, j.country].filter(Boolean).join(", ")}</span>
                {j.salary && <span className="chip bg-emerald-50 text-emerald-700">{j.salary}</span>}
                {j.accommodation && <span className="chip"><Home size={12} /> Accommodation</span>}
                <span className="chip">Posted {fmtDate(j.created_at)}</span>
              </div>
              <p className="mt-3 text-sm"><span className="font-semibold">Why it fits:</span> {j.reasons.join(" · ")}</p>
              <details className="mt-3">
                <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Apply</summary>
                <form action={applyJob} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input type="hidden" name="id" value={j.id} />
                  <input name="cover_note" maxLength={2000} placeholder="Short cover note (optional)" className="input flex-1" />
                  <SubmitButton>Submit application</SubmitButton>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}

      <h2 className="mb-3 mt-10 flex items-center gap-2 font-bold"><Sparkles size={17} /> Live vacancies for you in {country}</h2>
      <p className="mb-4 text-sm text-ink-900/55">
        Job Discovery AI: {isSchoolSide(u.role) ? "principal and head-of-school" : `${subject || "teaching"}`} roles from permitted job sources.{" "}
        <Link href="/dashboard/jobs?tab=worldwide" className="font-semibold text-ink-700 hover:underline">Search other countries →</Link>
      </p>
      <LiveMatches category={category} country={country} keywords={u.role === "teacher" ? subject : ""} />
    </>
  );
}
