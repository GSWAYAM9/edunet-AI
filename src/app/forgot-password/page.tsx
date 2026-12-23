import { redirect } from "next/navigation";
import ForgotPasswordForm from "./ForgotPasswordForm";

export default function ForgotPasswordPage() {
  // Password reset needs an email service, which isn't configured yet.
  redirect("/sign-in");
  return <ForgotPasswordForm />;
}
