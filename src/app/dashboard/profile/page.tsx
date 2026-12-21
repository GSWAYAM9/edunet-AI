import { Settings } from "lucide-react";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { ProfileForm } from "@/components/ProfileForm";

export const metadata = { title: "Profile – Principals Connect AI" };

export default async function ProfilePage() {
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={Settings} title={u.role === "vendor" ? "Company Profile" : "Profile & settings"} subtitle={`Signed in as ${u.email}. Your profile helps the AI assistant and other members find you.`} />
      <div className="card max-w-3xl p-6"><ProfileForm initial={u} mode="edit" /></div>
    </>
  );
}
