import { redirect } from "next/navigation";
import { isPasswordEnabled } from "@/lib/auth";
import ForgotPasswordForm from "./ForgotPasswordForm";

export default function ForgotPasswordPage() {
  if (!isPasswordEnabled) redirect("/sign-in");
  return <ForgotPasswordForm />;
}
