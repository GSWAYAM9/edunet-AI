import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, FileText, Globe, ImageIcon, MessageSquare, PlaySquare, School, Share2, ThumbsUp, Users, Store } from "lucide-react";
import { Logo } from "@/components/Logo";
import { IntroVideo } from "@/components/IntroVideo";
import { MODULES } from "@/lib/modules";
import { getSession } from "@/lib/session";


export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (error) redirect(`/sign-in?error=${encodeURIComponent(error.slice(0, 40))}`);
  const session = await getSession().catch(() => null);
  const primaryHref = session ? "/dashboard" : "/sign-up";
  // Presenter intro video for the hero card. Set INTRO_VIDEO_URL (e.g. a Vercel Blob URL or /educonnect-intro.mp4).
  const introVideo = process.env.INTRO_VIDEO_URL?.trim() || "/educonnect-intro.mp4";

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
            <a href="#community" className="hover:text-white">Community</a>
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
              portal, vendor marketplace and School ERP, with a community feed to share photos, videos and articles.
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
                [String(MODULES.length), "Integrated modules"],
                ["Feed", "Photos, videos & articles"],
                ["Global", "Schools, jobs & vendors"],
              ].map(([k, v]) => (
                <div key={v}>
                  <dt className="h-display text-3xl font-semibold text-white">{k}</dt>
                  <dd className="mt-1 text-xs leading-snug text-white/55">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Feed preview */}
          <div className="relative">
            <div className="floaty card relative overflow-hidden p-0 text-ink-900 shadow-2xl shadow-black/30">
              <div className="flex items-center gap-3 p-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink-900 text-white"><School size={20} /></span>
                <div className="flex-1 rounded-full border border-ink-900/15 px-5 py-3 text-sm font-semibold text-ink-900/55">Start a post</div>
              </div>
              <div className="grid grid-cols-3 border-b border-ink-900/5 px-3 pb-3 text-sm font-semibold text-ink-900/70">
                <span className="flex items-center justify-center gap-2 py-2"><PlaySquare size={18} className="text-emerald-700" /> Video</span>
                <span className="flex items-center justify-center gap-2 py-2"><ImageIcon size={18} className="text-sky-700" /> Photo</span>
                <span className="flex items-center justify-center gap-2 py-2"><FileText size={18} className="text-orange-700" /> Article</span>
              </div>
              {introVideo ? (
                <div className="bg-paper p-4">
                  <IntroVideo src={introVideo} poster={process.env.INTRO_VIDEO_POSTER || "/educonnect-intro.jpg"} />
                </div>
              ) : (
              <div className="space-y-3 bg-paper p-5">
                {[
                  ["Share school moments", "Annual day, science fairs and sports meets — in photos and videos."],
                  ["Write articles", "Leadership lessons, policies and ideas that worked in your school."],
                  ["Like, comment, follow", "Discuss with principals, teachers and vendors worldwide."],
                ].map(([t, d]) => (
                  <div key={t} className="rounded-xl bg-white p-3.5 ring-1 ring-ink-900/5">
                    <p className="text-sm font-semibold">{t}</p>
                    <p className="text-xs text-ink-900/60">{d}</p>
                  </div>
                ))}
              </div>
              )}
              <div className="grid grid-cols-3 px-3 py-2 text-sm font-semibold text-ink-900/60">
                <span className="flex items-center justify-center gap-2 py-2"><ThumbsUp size={17} /> Like</span>
                <span className="flex items-center justify-center gap-2 py-2"><MessageSquare size={17} /> Comment</span>
                <span className="flex items-center justify-center gap-2 py-2"><Share2 size={17} /> Share</span>
              </div>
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
              <circle cx="160" cy="160" r="150" fill="none" stroke="#06305e" strokeOpacity=".12" strokeDasharray="4 6" />
              <circle cx="160" cy="160" r="105" fill="none" stroke="#06305e" strokeOpacity=".1" />
              {MODULES.slice(1).map((_, i, arr) => {
                const a = (i / arr.length) * Math.PI * 2;
                return <circle key={i} cx={160 + 150 * Math.cos(a)} cy={160 + 150 * Math.sin(a)} r="6" fill={i % 2 ? "#0b8fd8" : "#124f93"} />;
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

      {/* ───────── Community ───────── */}
      <section id="community" className="relative overflow-hidden bg-ink-950 py-24 text-white">
        <div className="grain absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-400">A feed made for educators</p>
            <h2 className="h-display mt-3 text-4xl font-semibold sm:text-5xl">Share what&apos;s happening at your school.</h2>
            <p className="mt-5 max-w-lg text-white/65">
              Post updates, photos, videos and articles. Scroll through what principals, teachers, schools and vendors
              around the world are sharing, and join the conversation.
            </p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {([
              [ImageIcon, "Photos", "Up to six photos in a post, shown large in the feed."],
              [PlaySquare, "Videos", "Upload a clip or paste a YouTube link — it plays right in the feed."],
              [FileText, "Articles", "Long-form writing with a headline for deeper ideas."],
              [Users, "Your network", "Follow people and switch to a feed of just your network."],
            ] as const).map(([I, t, d]) => (
              <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <I size={20} className="text-gold-400" />
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-white/65">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ───────── Who it's for ───────── */}
      <section id="join" className="mx-auto max-w-7xl px-5 py-24 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { t: "For principals", d: "Build your professional network, find your next role, train your staff and share your school’s story.", b: "Join as a principal" },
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
