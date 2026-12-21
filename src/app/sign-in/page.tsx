import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled } from "@/lib/auth";
import SignInForm from "./SignInForm";

export const metadata = { title: "Sign in – Principals Connect AI" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string; error?: string }> }) {
  const { reset, error } = await searchParams;
  if (await getSession()) redirect("/dashboard");
  return <SignInForm googleEnabled={isGoogleEnabled} justReset={reset === "1"} oauthError={error ? error.slice(0, 40) : null} />;
}
