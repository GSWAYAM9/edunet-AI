import Link from "next/link";

/** EduConnect wordmark. `dark` = white lettering for dark backgrounds. */
export function Logo({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className="inline-flex flex-col items-start gap-1" aria-label="EduConnect home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dark ? "/educonnect-logo-white.png" : "/educonnect-logo.png"} alt="EduConnect" width={1079} height={156} className="h-7 w-auto" />
      <span className={`pl-0.5 text-[0.6rem] font-bold uppercase tracking-[0.22em] ${dark ? "text-gold-400" : "text-gold-600"}`}>
        Principals Connect AI
      </span>
    </Link>
  );
}
