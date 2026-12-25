import { Settings } from "lucide-react";
import { requireUser } from "@/lib/session";
import { ProfileForm } from "@/components/ProfileForm";
import { ProfileView } from "@/components/profile/ProfileView";
import { Activity } from "@/components/profile/Activity";

export const metadata = { title: "My profile – EduConnect" };

export default async function ProfilePage() {
  const u = await requireUser();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <ProfileView userId={u.id} viewerId={u.id} />
      <section id="settings" className="card scroll-mt-24 p-6 sm:p-8">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Settings size={18} /> {u.role === "vendor" ? "Company details" : "Profile details"}</h2>
        <p className="mb-5 text-xs text-ink-900/50">Signed in as {u.email}. Your position, school, board and experience shown above come from here, and help the AI match you with jobs, people and vendors.</p>
        <ProfileForm initial={u} mode="edit" />
      </section>
      <Activity userId={u.id} me={{ id: u.id, name: u.name, image: u.image ?? null }} />
    </div>
  );
}
