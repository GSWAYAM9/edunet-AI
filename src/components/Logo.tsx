import Link from "next/link";

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect width="40" height="40" rx="11" fill="#0b1b3f" />
      <circle cx="20" cy="20" r="11" fill="none" stroke="#eebd4a" strokeWidth="2" />
      <ellipse cx="20" cy="20" rx="4.6" ry="11" fill="none" stroke="#eebd4a" strokeWidth="1.6" opacity=".75" />
      <path d="M9 20h22" stroke="#eebd4a" strokeWidth="1.6" opacity=".75" />
      <circle cx="29.5" cy="11" r="3.2" fill="#ffffff" />
    </svg>
  );
}

export function Logo({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <LogoMark />
      <span className={`leading-none ${dark ? "text-white" : "text-ink-900"}`}>
        <span className="block h-display text-[1.15rem] font-semibold">Principals Connect</span>
        <span className={`block text-[0.62rem] font-bold uppercase tracking-[0.22em] ${dark ? "text-gold-400" : "text-gold-600"}`}>
          AI · Global Network
        </span>
      </span>
    </Link>
  );
}
