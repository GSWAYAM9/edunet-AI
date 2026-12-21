import { redirect } from "next/navigation";
import { isPasswordEnabled } from "@/lib/auth";
import ResetPasswordForm from "./ResetPasswordForm";

export const metadata = { title: "Choose a new password – Principals Connect AI" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  if (!isPasswordEnabled) redirect("/sign-in");
  const { token, error } = await searchParams;
  return <ResetPasswordForm token={token ?? null} invalid={Boolean(error) || !token} />;
}
