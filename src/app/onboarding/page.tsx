import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { ProfileForm } from "@/components/ProfileForm";
import { getSession } from "@/lib/session";

export const metadata = { title: "Complete your profile – Principals Connect AI" };

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (session.user.onboarded) redirect("/dashboard");
  return (
    <AuthShell wide>
      <h1 className="h-display text-3xl font-semibold">Complete your profile</h1>
      <p className="mb-8 mt-1.5 text-sm text-ink-900/60">
        A few details help the AI assistant match you with the right people, schools and vendors.
      </p>
      <ProfileForm initial={session.user} mode="onboarding" />
    </AuthShell>
  );
}
