import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled, isPasswordEnabled } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { GoogleAuthCard } from "@/components/GoogleAuthCard";
import SignUpForm from "./SignUpForm";

export const metadata = { title: "Create your account – Principals Connect AI" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (await getSession()) redirect("/dashboard");
  if (isPasswordEnabled) return <SignUpForm googleEnabled={isGoogleEnabled} />;
  return (
    <AuthShell>
      <GoogleAuthCard mode="sign-up" googleEnabled={isGoogleEnabled} error={error ? error.slice(0, 40) : null} />
    </AuthShell>
  );
}
