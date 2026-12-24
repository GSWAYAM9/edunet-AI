import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, Globe, Mic, Sparkles, School, Users, Store, Send } from "lucide-react";
import { Logo } from "@/components/Logo";
import { MODULES } from "@/lib/modules";
import { getSession } from "@/lib/session";

const PROMPTS = [
  "Find an experienced mathematics teacher for my CBSE school.",
  "Find principal vacancies in Dubai with accommodation.",
  "Compare five school ERP providers.",
  "Find an international school interested in a student exchange programme.",
  "Organise a NASA educational tour for 30 students.",
  "Find competitive examinations for Grade 8 students.",
  "Prepare a teacher performance evaluation report.",
  "Recommend AI tools to improve school administration.",
];

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (error) redirect(`/sign-in?error=${encodeURIComponent(error.slice(0, 40))}`);
  const session = await getSession().catch(() => null);
  const primaryHref = session ? "/dashboard" : "/sign-up";

  return (
    <main className="overflow-x-hidden">
      {/* ───────── Hero ───────── */}
      <section className="relative bg-ink-900 text-white">
        <div className="grain absolute inset-0" />
        <div className="absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-ink-700/50 blur-3xl" />
        <div className="absolute -left-32 bottom-0 h-72 w-72 rounded-full bg-gold-500/15 blur-3xl" />

        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-8">
          <Logo dark />
          <nav className="hidden items-center gap-8 text-sm text-white/75 md:flex">
            <a href="#ecosystem" className="hover:text-white">Ecosystem</a>
            <a href="#modules" className="hover:text-white">Modules</a>
            <a href="#ai" className="hover:text-white">AI Assistant</a>
            <a href="#join" className="hover:text-white">Who it&apos;s for</a>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Link href="/dashboard" className="btn-gold">Go to dashboard <ArrowRight size={16} /></Link>
            ) : (
              <>
                <Link href="/sign-in" className="btn text-white/85 hover:text-white">Sign in</Link>
                <Link href="/sign-up" className="btn-gold">Join free</Link>
              </>
            )}
          </div>
        </header>

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 px-5 pb-24 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:pb-32 lg:pt-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-gold-300">
              <Globe size={14} /> A Nilaa AI × Go4Guru initiative
            </span>
            <h1 className="h-display mt-6 text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-[4.6rem]">
              Connecting School Leaders.
              <span className="block text-gold-400">Empowering Global Education.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
              One ecosystem for principals, schools and education providers — a professional network, global job
              portal, vendor marketplace and School ERP, run by an AI assistant that understands schools.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href={primaryHref} className="btn-gold px-7 py-3 text-base">
                {session ? "Open your dashboard" : "Create your free account"} <ArrowRight size={18} />
              </Link>
              <a href="#modules" className="btn px-7 py-3 text-base text-white ring-1 ring-white/25 hover:bg-white/10">
                Explore the platform
              </a>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-8">
              {[
                [String(MODULES.filter((m) => m.slug !== "assistant").length), "Integrated modules"],
                ["24/7", "AI assistant for every principal"],
                ["Global", "Schools, jobs & vendors"],
              ].map(([k, v]) => (
                <div key={v}>
                  <dt className="h-display text-3xl font-semibold text-white">{k}</dt>
                  <dd className="mt-1 text-xs leading-snug text-white/55">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* AI demo card */}
          <div className="relative">
            <div className="floaty card relative overflow-hidden p-0 text-ink-900 shadow-2xl shadow-black/30">
              <div className="flex items-center gap-2 border-b border-ink-900/5 bg-paper px-5 py-3">
                <Sparkles size={16} className="text-gold-600" />
                <span className="text-sm font-semibold">AI Assistant</span>
                <span className="ml-auto chip bg-emerald-50 text-emerald-700">● Matches real listings</span>
              </div>
              <div className="space-y-4 p-5">
                <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink-900 px-4 py-2.5 text-sm text-white">
                  Find principal vacancies in Dubai with accommodation.
                </div>
                <div className="max-w-[95%] rounded-2xl rounded-bl-sm bg-paper px-4 py-3 text-sm">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip bg-white">🔎 Job Portal</span>
                    <span className="chip bg-white">🔎 Members</span>
                  </div>
                  <p className="mt-2.5 font-medium">Here&apos;s how I answer this:</p>
                  <ul className="mt-2 space-y-2">
                    {[
                      ["Search live vacancies", "Principal roles in Dubai posted by schools on the network"],
                      ["Filter by your needs", "Accommodation, board, salary and experience"],
                      ["Show the best matches", "With one-click apply from the Job Portal"],
                    ].map(([t, d]) => (
                      <li key={t} className="rounded-xl bg-white p-3 ring-1 ring-ink-900/5">
                        <p className="font-semibold">{t}</p>
                        <p className="text-xs text-ink-900/60">{d}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="flex items-center gap-2 border-t border-ink-900/5 px-4 py-3">
                <div className="flex-1 rounded-full bg-paper px-4 py-2 text-xs text-ink-900/40">Type or speak a requirement…</div>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-paper text-ink-900/60"><Mic size={15} /></span>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gold-500 text-white"><Send size={15} /></span>
              </div>
            </div>
            <div className="absolute -left-8 -top-8 hidden rounded-2xl bg-white px-4 py-3 text-ink-900 shadow-xl sm:block">
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-ink-900/50">Powered by</p>
              <p className="text-sm font-semibold">Google Gemini</p>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Ecosystem ───────── */}
      <section id="ecosystem" className="mx-auto max-w-7xl px-5 py-24 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">The platform ecosystem</p>
          <h2 className="h-display mt-3 text-4xl font-semibold sm:text-5xl">
            LinkedIn + Education Marketplace + AI School Management
          </h2>
          <p className="mt-4 text-ink-900/65">
            Not another social app — a global digital ecosystem built exclusively for school leaders, institutions and
            education service providers.
          </p>
        </div>

        <div className="mt-16 grid items-center gap-10 lg:grid-cols-[1fr_auto_1fr]">
          <div className="space-y-4">
            {[
              { icon: Users, t: "Principals", d: "Network, hire, learn and lead with AI support." },
              { icon: School, t: "Schools", d: "Run operations, find partners and grow admissions." },
              { icon: Store, t: "Vendors", d: "Reach decision-makers and respond to quotations." },
            ].map(({ icon: I, t, d }) => (
              <div key={t} className="card flex items-start gap-4 p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink-900 text-gold-400"><I size={20} /></span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm text-ink-900/60">{d}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Orbit graphic */}
          <div className="relative mx-auto h-80 w-80">
            <svg viewBox="0 0 320 320" className="spin-slow absolute inset-0">
              <circle cx="160" cy="160" r="150" fill="none" stroke="#273747" strokeOpacity=".12" strokeDasharray="4 6" />
              <circle cx="160" cy="160" r="105" fill="none" stroke="#273747" strokeOpacity=".1" />
              {MODULES.slice(1).map((_, i, arr) => {
                const a = (i / arr.length) * Math.PI * 2;
                return <circle key={i} cx={160 + 150 * Math.cos(a)} cy={160 + 150 * Math.sin(a)} r="6" fill={i % 2 ? "#24a771" : "#36506a"} />;
              })}
            </svg>
            <div className="absolute inset-[22%] grid place-items-center rounded-full bg-ink-900 text-center text-white shadow-2xl shadow-ink-900/30">
              <div>
                <Globe className="mx-auto text-gold-400" size={30} />
                <p className="h-display mt-2 text-lg font-semibold leading-tight">Principals<br />Connect AI</p>
                <p className="mt-1 text-[0.6rem] uppercase tracking-[0.2em] text-white/50">Global Education Network</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap content-center gap-2.5">
            {MODULES.map((m) => (
              <span key={m.slug} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-medium ring-1 ring-ink-900/10">
                <m.icon size={15} className="text-ink-700" /> {m.short === "Network" ? "Global Networking" : m.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Modules ───────── */}
      <section id="modules" className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">Major modules</p>
              <h2 className="h-display mt-3 text-4xl font-semibold sm:text-5xl">Everything a school leader needs, in one login.</h2>
            </div>
            <Link href={primaryHref} className="btn-primary">Get started <ArrowRight size={16} /></Link>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <div key={m.slug} className="group card p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className={`grid h-11 w-11 place-items-center rounded-xl text-white ${m.accent}`}>
                  <m.icon size={20} />
                </span>
                <h3 className="mt-5 text-lg font-bold">{m.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-900/60">{m.description}</p>
                <ul className="mt-4 space-y-1.5">
                  {m.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-ink-900/80">
                      <Check size={14} className="text-emerald-600" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── AI ───────── */}
      <section id="ai" className="relative overflow-hidden bg-ink-950 py-24 text-white">
        <div className="grain absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-400">How AI makes it different</p>
            <h2 className="h-display mt-3 text-4xl font-semibold sm:text-5xl">Just say what your school needs.</h2>
            <p className="mt-5 max-w-lg text-white/65">
              Every registered principal gets an AI assistant powered by Google Gemini. Type or speak a requirement — it
              searches the network and matches you with professionals, schools, vendors and programmes, then drafts the
              reports and comparisons you need.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-white/80">
              {["Matches against live jobs, members, vendors and schools", "Voice input in the browser", "Writes evaluations, circulars and comparisons", "Uses your School ERP data for reports"].map((x) => (
                <li key={x} className="flex items-center gap-3"><Check size={16} className="text-gold-400" /> {x}</li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PROMPTS.map((p, i) => (
              <Link
                key={p}
                href={session ? `/dashboard/assistant?q=${encodeURIComponent(p)}` : "/sign-up"}
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm leading-snug text-white/85 transition hover:border-gold-400/60 hover:bg-white/[0.07]"
              >
                <span className="mb-2 block text-[0.65rem] font-bold uppercase tracking-wider text-gold-400/80">Try {String(i + 1).padStart(2, "0")}</span>
                “{p}”
                <ArrowRight size={14} className="mt-3 text-white/30 transition group-hover:translate-x-1 group-hover:text-gold-400" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Who it's for ───────── */}
      <section id="join" className="mx-auto max-w-7xl px-5 py-24 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { t: "For principals", d: "Build your professional network, find your next role, train your staff and get an AI chief of staff.", b: "Join as a principal" },
            { t: "For schools", d: "Run admissions, fees, attendance and transport, find sister schools and organise tours.", b: "Register your school" },
            { t: "For vendors", d: "List products and services in front of school decision-makers and receive quotation requests.", b: "List your business" },
          ].map((c, i) => (
            <div key={c.t} className={`rounded-3xl p-8 ${i === 1 ? "bg-ink-900 text-white" : "card"}`}>
              <h3 className="h-display text-2xl font-semibold">{c.t}</h3>
              <p className={`mt-3 text-sm leading-relaxed ${i === 1 ? "text-white/70" : "text-ink-900/60"}`}>{c.d}</p>
              <Link href={primaryHref} className={`${i === 1 ? "btn-gold" : "btn-primary"} mt-7`}>{c.b} <ArrowRight size={16} /></Link>
            </div>
          ))}
        </div>
      </section>

      {/* ───────── Footer ───────── */}
      <footer className="border-t border-ink-900/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <Logo />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-900/55">
            <Link href="/terms" className="hover:text-ink-900">Terms</Link>
            <Link href="/privacy" className="hover:text-ink-900">Privacy</Link>
            <span>© {new Date().getFullYear()} Principals Connect AI · Powered by Nilaa AI &amp; Go4Guru</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
