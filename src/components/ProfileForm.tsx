"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { ProfileFields, toUserFields, validateProfile, type Profile } from "./ProfileFields";
import { ROLES } from "@/lib/modules";
import { COUNTRIES } from "@/lib/countries";
import { authClient } from "@/lib/auth-client";

type Initial = {
  name: string; phone?: string | null; country?: string | null; city?: string | null;
  role?: string | null; designation?: string | null; organization?: string | null; board?: string | null;
  schoolType?: string | null; experienceYears?: number | null; studentStrength?: number | null;
  vendorCategory?: string | null; website?: string | null; bio?: string | null; interests?: string | null;
};

export function ProfileForm({ initial, mode }: { initial: Initial; mode: "onboarding" | "edit" }) {
  const router = useRouter();
  const [basic, setBasic] = useState({
    name: initial.name ?? "", phone: initial.phone ?? "", country: initial.country ?? "India", city: initial.city ?? "",
  });
  const [profile, setProfile] = useState<Profile>({
    role: initial.role ?? "principal",
    designation: initial.designation ?? "", organization: initial.organization ?? "", board: initial.board ?? "",
    schoolType: initial.schoolType ?? "", experienceYears: initial.experienceYears?.toString() ?? "",
    studentStrength: initial.studentStrength?.toString() ?? "", vendorCategory: initial.vendorCategory ?? "",
    website: initial.website ?? "", bio: mode === "edit" ? "" : initial.bio ?? "", // in edit mode the description is edited under About
    interests: initial.interests ? initial.interests.split(",").map((s) => s.trim()).filter(Boolean) : [],
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (basic.name.trim().length < 2) return setError("Enter your full name.");
    if (!basic.city.trim()) return setError("Enter your city.");
    const v = validateProfile(profile);
    if (v) return setError(v);
    setLoading(true);
    const { error } = await authClient.updateUser({
      name: basic.name.trim(), phone: basic.phone.trim() || undefined, country: basic.country, city: basic.city.trim(),
      ...toUserFields(profile), onboarded: true,
    });
    setLoading(false);
    if (error) return setError(error.message ?? "Could not save your profile.");
    if (mode === "onboarding") router.push("/dashboard");
    else setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <label className="label">I am a</label>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <button type="button" key={r.value} onClick={() => setProfile({ ...profile, role: r.value, designation: "" })}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition ${profile.role === r.value ? "bg-ink-900 text-white ring-ink-900" : "bg-white ring-ink-900/15"}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Full name *</label>
          <input className="input" value={basic.name} onChange={(e) => setBasic({ ...basic, name: e.target.value })} />
        </div>
        <div>
          <label className="label">Phone</label>
          <input className="input" type="tel" value={basic.phone} onChange={(e) => setBasic({ ...basic, phone: e.target.value })} />
        </div>
        <div>
          <label className="label">Country *</label>
          <select className="input" value={basic.country} onChange={(e) => setBasic({ ...basic, country: e.target.value })}>
            {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">City *</label>
          <input className="input" value={basic.city} onChange={(e) => setBasic({ ...basic, city: e.target.value })} />
        </div>
      </div>
      <ProfileFields value={profile} onChange={setProfile} hideBio={mode === "edit"} />
      {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      {saved && <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700"><Check size={16} /> Profile saved</p>}
      <button className="btn-primary px-6" disabled={loading}>
        {loading && <LoaderCircle size={16} className="animate-spin" />}
        {mode === "onboarding" ? "Finish setup" : "Save profile"}
      </button>
    </form>
  );
}
