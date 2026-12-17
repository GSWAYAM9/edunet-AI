import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled } from "@/lib/auth";
import SignUpForm from "./SignUpForm";

export const metadata = { title: "Create your account – Principals Connect AI" };

export default async function SignUpPage() {
  if (await getSession()) redirect("/dashboard");
  return <SignUpForm googleEnabled={isGoogleEnabled} />;
}
