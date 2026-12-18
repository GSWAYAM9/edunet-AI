"use client";
import Link from "next/link";
import { useState } from "react";
import { LoaderCircle, MailCheck } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await authClient.requestPasswordReset({
      email: email.trim().toLowerCase(),
      redirectTo: "/reset-password",
    });
    setLoading(false);
    if (error) return setError(error.message ?? "Could not send the reset email. Please try again.");
    setSent(true);
  }

  return (
    <AuthShell>
      <h1 className="h-display text-3xl font-semibold">Reset your password</h1>
      {sent ? (
        <div className="mt-8 rounded-2xl bg-emerald-50 p-5 text-sm text-emerald-800">
          <MailCheck className="mb-2" size={22} />
          If an account exists for <strong>{email}</strong>, we&apos;ve sent a link to reset your password. It expires in 1 hour.
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-sm text-ink-900/60">Enter your email and we&apos;ll send you a reset link.</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
            <button className="btn-primary w-full py-3" disabled={loading}>
              {loading && <LoaderCircle size={16} className="animate-spin" />} Send reset link
            </button>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-sm text-ink-900/60">
        <Link href="/sign-in" className="font-semibold text-ink-700 hover:underline">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
