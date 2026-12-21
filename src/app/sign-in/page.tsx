import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled, isPasswordEnabled } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { GoogleAuthCard } from "@/components/GoogleAuthCard";
import SignInForm from "./SignInForm";

export const metadata = { title: "Sign in – Principals Connect AI" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (await getSession()) redirect("/dashboard");
  // Email + password only exists for local testing (ALLOW_PASSWORD_AUTH=true).
  if (isPasswordEnabled) return <SignInForm googleEnabled={isGoogleEnabled} oauthError={error ? error.slice(0, 40) : null} />;
  return (
    <AuthShell>
      <GoogleAuthCard mode="sign-in" googleEnabled={isGoogleEnabled} error={error ? error.slice(0, 40) : null} />
    </AuthShell>
  );
}
