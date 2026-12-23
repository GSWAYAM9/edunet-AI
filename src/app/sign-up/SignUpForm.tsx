"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";
import { ProfileFields, emptyProfile, toUserFields, validateProfile, type Profile } from "@/components/ProfileFields";
import { ROLES } from "@/lib/modules";
import { COUNTRIES } from "@/lib/countries";
import { signIn, signUp } from "@/lib/auth-client";

const STEPS = ["Account type", "Your details", "Profile"];

export default function SignUpForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [account, setAccount] = useState({ name: "", email: "", password: "", confirm: "", phone: "", country: "India", city: "" });
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [agree, setAgree] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setA = (k: keyof typeof account, v: string) => setAccount((a) => ({ ...a, [k]: v }));

  function validateAccount() {
    if (account.name.trim().length < 2) return "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(account.email)) return "Enter a valid email address.";
    if (account.password.length < 8) return "Password must be at least 8 characters.";
    if (account.password !== account.confirm) return "Passwords do not match.";
    if (!/^[+\d][\d\s-]{6,}$/.test(account.phone)) return "Enter a valid phone number.";
    if (!account.city.trim()) return "Enter your city.";
    return null;
  }

  function next() {
    setError(null);
    if (step === 1) {
      const e = validateAccount();
      if (e) return setError(e);
    }
    setStep((s) => s + 1);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const v = validateProfile(profile);
    if (v) return setError(v);
    if (!agree) return setError("Please accept the terms to continue.");
    setLoading(true);
    const { error } = await signUp.email({
      name: account.name.trim(),
      email: account.email.trim().toLowerCase(),
      password: account.password,
      phone: account.phone.trim(),
      country: account.country,
      city: account.city.trim(),
      ...toUserFields(profile),
      onboarded: true,
      callbackURL: "/dashboard?verified=1",
    });
    setLoading(false);
    if (error) {
      setError(/exist/i.test(error.message ?? "")
        ? "An account with this email already exists. Sign in instead (use “Continue with Google” if you signed up with Google)."
        : error.status === 429 ? "Too many attempts. Please wait a minute and try again." : error.message ?? "Could not create your account.");
      if (/exist/i.test(error.message ?? "")) setStep(1);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <AuthShell wide>
      <h1 className="h-display text-3xl font-semibold">Join Principals Connect AI</h1>
      <p className="mt-1.5 text-sm text-ink-900/60">
        Already a member? <Link href="/sign-in" className="font-semibold text-ink-700 underline-offset-2 hover:underline">Sign in</Link>
      </p>

      {/* Stepper */}
      <ol className="mt-8 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i < step ? "bg-emerald-600 text-white" : i === step ? "bg-ink-900 text-white" : "bg-paper-2 text-ink-900/50"}`}>
              {i < step ? <Check size={14} /> : i + 1}
            </span>
            <span className={`hidden text-xs font-semibold sm:block ${i === step ? "text-ink-900" : "text-ink-900/45"}`}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-ink-900/10" />}
          </li>
        ))}
      </ol>

      <form onSubmit={step === 2 ? submit : (e) => { e.preventDefault(); next(); }} className="mt-8">
        {step === 0 && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {ROLES.map((r) => {
                const on = profile.role === r.value;
                return (
                  <button type="button" key={r.value}
                    onClick={() => setProfile({ ...emptyProfile(r.value), interests: profile.interests })}
                    className={`rounded-2xl p-4 text-left ring-1 transition ${on ? "bg-ink-900 text-white ring-ink-900" : "bg-white ring-ink-900/10 hover:ring-ink-900/30"}`}>
                    <span className="flex items-center justify-between">
                      <span className="font-semibold">{r.label}</span>
                      {on && <Check size={16} className="text-gold-400" />}
                    </span>
                    <span className={`mt-1 block text-xs ${on ? "text-white/65" : "text-ink-900/55"}`}>{r.hint}</span>
                  </button>
                );
              })}
            </div>
            {googleEnabled && (
              <>
                <div className="flex items-center gap-3 text-xs text-ink-900/40"><span className="h-px flex-1 bg-ink-900/10" />or<span className="h-px flex-1 bg-ink-900/10" /></div>
                <GoogleButton label="Sign up with Google" onClick={() => signIn.social({ provider: "google", callbackURL: "/dashboard", newUserCallbackURL: "/onboarding", errorCallbackURL: "/sign-in" })} />
              </>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Full name *</label>
              <input className="input" autoComplete="name" value={account.name} onChange={(e) => setA("name", e.target.value)} placeholder="Dr. Anjali Sharma" />
            </div>
            <div>
              <label className="label">Email *</label>
              <input className="input" type="email" autoComplete="email" value={account.email} onChange={(e) => setA("email", e.target.value)} placeholder="you@school.edu" />
            </div>
            <div>
              <label className="label">Phone *</label>
              <input className="input" type="tel" autoComplete="tel" value={account.phone} onChange={(e) => setA("phone", e.target.value)} placeholder="+91 98765 43210" />
            </div>
            <div className="relative">
              <label className="label">Password *</label>
              <input className="input pr-10" type={showPw ? "text" : "password"} autoComplete="new-password" value={account.password} onChange={(e) => setA("password", e.target.value)} placeholder="At least 8 characters" />
              <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute bottom-2.5 right-3 text-ink-900/40 hover:text-ink-900" aria-label="Show password">
                {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <div>
              <label className="label">Confirm password *</label>
              <input className="input" type={showPw ? "text" : "password"} autoComplete="new-password" value={account.confirm} onChange={(e) => setA("confirm", e.target.value)} />
            </div>
            <div>
              <label className="label">Country *</label>
              <select className="input" value={account.country} onChange={(e) => setA("country", e.target.value)}>
                {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">City *</label>
              <input className="input" autoComplete="address-level2" value={account.city} onChange={(e) => setA("city", e.target.value)} placeholder="e.g. New Delhi" />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <ProfileFields value={profile} onChange={setProfile} />
            <label className="flex items-start gap-2.5 text-sm text-ink-900/70">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink-900" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              I agree to the <Link href="/terms" target="_blank" className="font-semibold underline">Terms of Service</Link> and <Link href="/privacy" target="_blank" className="font-semibold underline">Privacy Policy</Link>, and confirm the information above is accurate.
            </label>
          </div>
        )}

        {error && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}

        <div className="mt-8 flex items-center justify-between">
          {step > 0 ? (
            <button type="button" onClick={() => { setError(null); setStep((s) => s - 1); }} className="btn-ghost"><ArrowLeft size={16} /> Back</button>
          ) : <span />}
          <button type="submit" className="btn-primary px-6" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="animate-spin" /> : null}
            {step === 2 ? "Create account" : "Continue"} {!loading && <ArrowRight size={16} />}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
