"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordForm({ token, invalid }: { token: string | null; invalid: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token ?? "" });
    setLoading(false);
    if (error) return setError(error.message ?? "This reset link is invalid or has expired.");
    router.push("/sign-in?reset=1");
  }

  return (
    <AuthShell>
      <h1 className="h-display text-3xl font-semibold">Choose a new password</h1>
      {invalid ? (
        <div className="mt-8 rounded-2xl bg-rose-50 p-5 text-sm text-rose-700">
          This reset link is invalid or has expired.{" "}
          <Link href="/forgot-password" className="font-semibold underline">Request a new one</Link>.
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4">
          <div>
            <label className="label">New password</label>
            <input className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          <div>
            <label className="label">Confirm new password</label>
            <input className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error && <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
          <button className="btn-primary w-full py-3" disabled={loading}>
            {loading && <LoaderCircle size={16} className="animate-spin" />} Save new password
          </button>
        </form>
      )}
    </AuthShell>
  );
}
