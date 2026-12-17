import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled } from "@/lib/auth";
import SignInForm from "./SignInForm";

export const metadata = { title: "Sign in – Principals Connect AI" };

export default async function SignInPage() {
  if (await getSession()) redirect("/dashboard");
  return <SignInForm googleEnabled={isGoogleEnabled} />;
}
