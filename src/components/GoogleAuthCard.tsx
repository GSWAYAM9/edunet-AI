"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { GoogleButton } from "./AuthShell";
import { signIn } from "@/lib/auth-client";

const ERRORS: Record<string, string> = {
  access_denied: "Google sign-in was cancelled.",
  account_not_linked: "This email is linked to an older account. Please contact support.",
};

/** Google-only sign-in / sign-up. New members complete their profile on /onboarding. */
export function GoogleAuthCard({ mode, googleEnabled, error }: { mode: "sign-in" | "sign-up"; googleEnabled: boolean; error?: string | null }) {
  const [loading, setLoading] = useState(false);
  const go = async () => {
    setLoading(true);
    await signIn.social({ provider: "google", callbackURL: "/dashboard", newUserCallbackURL: "/onboarding", errorCallbackURL: `/${mode}` });
  };

  return (
    <div>
      <h1 className="h-display text-3xl font-semibold">{mode === "sign-in" ? "Welcome back" : "Join Principals Connect AI"}</h1>
      <p className="mt-1.5 text-sm text-ink-900/60">
        {mode === "sign-in" ? "Sign in to your school leadership network." : "Create your free account in a few seconds with Google."}
      </p>

      {mode === "sign-up" && (
        <ul className="mt-6 space-y-2 text-sm text-ink-900/75">
          {["Principals, schools, teachers and vendors", "Global job portal, vendor marketplace and School ERP", "AI Assistant and AI Teacher included"].map((x) => (
            <li key={x} className="flex items-center gap-2"><Check size={15} className="text-emerald-600" /> {x}</li>
          ))}
        </ul>
      )}

      {error && <p className="mt-6 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{ERRORS[error] ?? "Google sign-in didn't complete. Please try again."}</p>}

      <div className="mt-8">
        {googleEnabled ? (
          <>
            {loading ? (
              <button className="btn-ghost w-full py-3" disabled><LoaderCircle size={18} className="animate-spin" /> Opening Google…</button>
            ) : (
              <GoogleButton label={mode === "sign-in" ? "Continue with Google" : "Sign up with Google"} onClick={go} />
            )}
            {mode === "sign-up" && (
              <p className="mt-3 text-center text-xs text-ink-900/50">Next, you&apos;ll choose your role and add your school or company details.</p>
            )}
          </>
        ) : (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Sign-in is being set up. Please check back shortly.</p>
        )}
      </div>

      <p className="mt-8 text-center text-xs leading-relaxed text-ink-900/50">
        By continuing you agree to our <Link href="/terms" className="underline">Terms of Service</Link> and{" "}
        <Link href="/privacy" className="underline">Privacy Policy</Link>.
      </p>
      <p className="mt-4 text-center text-sm text-ink-900/60">
        {mode === "sign-in" ? (
          <>New to Principals Connect AI? <Link href="/sign-up" className="font-semibold text-ink-700 hover:underline">Create an account</Link></>
        ) : (
          <>Already a member? <Link href="/sign-in" className="font-semibold text-ink-700 hover:underline">Sign in</Link></>
        )}
      </p>
    </div>
  );
}
