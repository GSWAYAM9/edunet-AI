"use client";
import { BOARDS, MODULES, VENDOR_CATEGORIES } from "@/lib/modules";

export type Profile = {
  role: string;
  designation: string;
  organization: string;
  board: string;
  schoolType: string;
  experienceYears: string;
  studentStrength: string;
  vendorCategory: string;
  website: string;
  bio: string;
  interests: string[];
};

export const emptyProfile = (role = "principal"): Profile => ({
  role, designation: "", organization: "", board: "", schoolType: "", experienceYears: "",
  studentStrength: "", vendorCategory: "", website: "", bio: "", interests: [],
});

const DESIGNATIONS: Record<string, string[]> = {
  principal: ["Principal", "Vice Principal", "Head of School", "Director", "Academic Coordinator", "Headmaster / Headmistress"],
  school: ["Chairperson / Trustee", "Director", "Principal", "Administrator", "Admissions Head"],
  teacher: ["PGT", "TGT", "PRT", "Subject Head", "Coordinator", "Special Educator", "Counsellor"],
  vendor: ["Founder / CEO", "Sales Head", "Business Development", "Partnerships Manager"],
};
const SCHOOL_TYPES = ["Day school", "Boarding school", "Day-cum-boarding", "International school", "Pre-school", "School group / chain"];

/** Converts the form state to the payload Better Auth expects. */
export function toUserFields(p: Profile) {
  return {
    role: p.role,
    designation: p.designation || undefined,
    organization: p.organization || undefined,
    board: p.board || undefined,
    schoolType: p.schoolType || undefined,
    experienceYears: p.experienceYears ? Number(p.experienceYears) : undefined,
    studentStrength: p.studentStrength ? Number(p.studentStrength) : undefined,
    vendorCategory: p.vendorCategory || undefined,
    website: p.website || undefined,
    bio: p.bio || undefined,
    interests: p.interests.join(", ") || undefined,
  };
}

export function validateProfile(p: Profile): string | null {
  if (!p.organization.trim()) return p.role === "vendor" ? "Enter your company name." : "Enter your school / organisation name.";
  if (!p.designation) return "Choose your designation.";
  if (p.role === "vendor" && !p.vendorCategory) return "Choose your product category.";
  if ((p.role === "principal" || p.role === "school") && !p.board) return "Choose your curriculum board.";
  return null;
}

export function ProfileFields({ value, onChange, hideBio = false }: { value: Profile; onChange: (p: Profile) => void; hideBio?: boolean }) {
  const set = (k: keyof Profile, v: string | string[]) => onChange({ ...value, [k]: v });
  const isVendor = value.role === "vendor";
  const isSchoolSide = value.role === "principal" || value.role === "school";
  const toggleInterest = (slug: string) =>
    set("interests", value.interests.includes(slug) ? value.interests.filter((s) => s !== slug) : [...value.interests, slug]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">{isVendor ? "Company name" : value.role === "teacher" ? "Current school / institution" : "School / organisation name"} *</label>
        <input className="input" value={value.organization} onChange={(e) => set("organization", e.target.value)}
          placeholder={isVendor ? "e.g. EduSuite Cloud" : "e.g. Greenfield Public School"} />
      </div>
      <div>
        <label className="label">Designation *</label>
        <select className="input" value={value.designation} onChange={(e) => set("designation", e.target.value)}>
          <option value="">Select…</option>
          {(DESIGNATIONS[value.role] ?? DESIGNATIONS.principal).map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>

      {isVendor ? (
        <div>
          <label className="label">Product / service category *</label>
          <select className="input" value={value.vendorCategory} onChange={(e) => set("vendorCategory", e.target.value)}>
            <option value="">Select…</option>
            {VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      ) : (
        <div>
          <label className="label">Curriculum board {isSchoolSide && "*"}</label>
          <select className="input" value={value.board} onChange={(e) => set("board", e.target.value)}>
            <option value="">Select…</option>
            {BOARDS.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
      )}

      {isSchoolSide && (
        <>
          <div>
            <label className="label">School type</label>
            <select className="input" value={value.schoolType} onChange={(e) => set("schoolType", e.target.value)}>
              <option value="">Select…</option>
              {SCHOOL_TYPES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Student strength</label>
            <input className="input" type="number" min={0} value={value.studentStrength} onChange={(e) => set("studentStrength", e.target.value)} placeholder="e.g. 1800" />
          </div>
        </>
      )}

      {!isVendor && value.role !== "school" && (
        <div>
          <label className="label">Years of experience</label>
          <input className="input" type="number" min={0} max={60} value={value.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} placeholder="e.g. 12" />
        </div>
      )}

      {(isVendor || value.role === "school") && (
        <div>
          <label className="label">Website</label>
          <input className="input" type="url" value={value.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" />
        </div>
      )}

      {!hideBio && <div className="sm:col-span-2">
        <label className="label">{isVendor ? "What do you offer schools?" : "Short bio"}</label>
        <textarea className="input min-h-24" value={value.bio} onChange={(e) => set("bio", e.target.value)} maxLength={600}
          placeholder={isVendor ? "Products, services, regions you serve…" : "Your experience, achievements and what you're looking for…"} />
      </div>}

      <div className="sm:col-span-2">
        <label className="label">I&apos;m interested in</label>
        <div className="flex flex-wrap gap-2">
          {MODULES.filter((m) => m.slug !== "assistant" && (value.role === "teacher" || !["ai-teacher", "training"].includes(m.slug))).map((m) => {
            const on = value.interests.includes(m.slug);
            return (
              <button type="button" key={m.slug} onClick={() => toggleInterest(m.slug)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-900/75 ring-ink-900/15 hover:ring-ink-900/30"}`}>
                <m.icon size={13} /> {m.short}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
