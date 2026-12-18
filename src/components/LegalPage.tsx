import Link from "next/link";
import { Logo } from "./Logo";

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-ink-900/10 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Logo />
          <Link href="/" className="text-sm font-semibold text-ink-700 hover:underline">Home</Link>
        </div>
      </header>
      <article className="mx-auto max-w-3xl px-5 py-12 text-[0.95rem] leading-relaxed text-ink-900/80
        [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink-900 [&_li]:my-1 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="h-display text-4xl font-semibold text-ink-900">{title}</h1>
        <p className="mt-2 text-sm text-ink-900/50">Last updated {updated}</p>
        {children}
        <h2>Contact</h2>
        <p>
          {CONTACT_EMAIL ? (
            <>Questions or requests: <a className="font-semibold underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</>
          ) : (
            <>Questions or requests can be sent through the contact details published on this website.</>
          )}
        </p>
      </article>
    </main>
  );
}
