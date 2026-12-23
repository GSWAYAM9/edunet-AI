"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";
import { signIn } from "@/lib/auth-client";

export default function SignInForm({ googleEnabled, justReset = false, oauthError = null }: { googleEnabled: boolean; justReset?: boolean; oauthError?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await signIn.email({ email: email.trim().toLowerCase(), password, rememberMe: remember });
    setLoading(false);
    if (error) {
      const m = error.message ?? "";
      return setError(/invalid|incorrect|not found|credential/i.test(m) || error.status === 401
        ? "Wrong email or password. If you created your account with Google, use “Continue with Google” instead."
        : error.status === 429 ? "Too many attempts. Please wait a minute and try again." : m || "Couldn't sign you in. Please try again.");
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <AuthShell>
      <h1 className="h-display text-3xl font-semibold">Welcome back</h1>
      <p className="mt-1.5 text-sm text-ink-900/60">Sign in to your school leadership network.</p>
      {oauthError && (
        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {oauthError === "account_not_linked"
            ? "This email is already registered with a password. Please sign in below with your email and password."
            : "Google sign-in didn't complete. Please try again, or sign in with your email and password."}
        </p>
      )}
      {justReset && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Password updated. Sign in with your new password.</p>}

      {googleEnabled && (
        <div className="mt-8 space-y-5">
          <GoogleButton onClick={() => signIn.social({ provider: "google", callbackURL: "/dashboard", newUserCallbackURL: "/onboarding", errorCallbackURL: "/sign-in" })} />
          <div className="flex items-center gap-3 text-xs text-ink-900/40"><span className="h-px flex-1 bg-ink-900/10" />or with email<span className="h-px flex-1 bg-ink-900/10" /></div>
        </div>
      )}

      <form onSubmit={submit} className="mt-8 space-y-4">
        <div>
          <label className="label">Email</label>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" />
        </div>
        <div className="relative">
          <label className="label">Password</label>
          <input className="input pr-10" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute bottom-2.5 right-3 text-ink-900/40 hover:text-ink-900" aria-label="Show password">
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-900/70">
            <input type="checkbox" className="h-4 w-4 accent-ink-900" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Keep me signed in
          </label>
        </div>
        {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
        <button className="btn-primary w-full py-3" disabled={loading}>
          {loading && <LoaderCircle size={16} className="animate-spin" />} Sign in
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-900/60">
        New to Principals Connect AI? <Link href="/sign-up" className="font-semibold text-ink-700 hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
