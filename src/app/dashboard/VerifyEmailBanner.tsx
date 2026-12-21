"use client";
import { useState } from "react";
import { CheckCircle2, LoaderCircle, MailWarning } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function VerifyEmailBanner({ email, verified, justVerified }: { email: string; verified: boolean; justVerified: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  if (justVerified && verified) {
    return (
      <div className="mb-6 flex items-center gap-3 rounded-2xl bg-emerald-50 px-5 py-3 text-sm text-emerald-800">
        <CheckCircle2 size={18} /> Your email is verified. You can now also sign in with Google using {email}.
      </div>
    );
  }
  if (verified) return null;

  async function resend() {
    setState("sending");
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/dashboard?verified=1" });
    setState(error ? "error" : "sent");
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900">
      <MailWarning size={18} className="shrink-0" />
      <p className="min-w-0 flex-1">
        <strong>Verify your email.</strong>{" "}
        {state === "sent" ? `We've sent a new link to ${email}. Check your inbox and spam folder.` : `We sent a link to ${email}. Verifying keeps your account secure and lets you sign in with Google.`}
        {state === "error" && " Couldn't send right now — please try again in a minute."}
      </p>
      <button onClick={resend} disabled={state === "sending" || state === "sent"} className="btn-ghost btn-sm">
        {state === "sending" && <LoaderCircle size={14} className="animate-spin" />}
        {state === "sent" ? "Sent" : "Resend link"}
      </button>
    </div>
  );
}
