import Link from "next/link";

/** The EduConnect diamond mark. On dark backgrounds it sits on a white tile so its edges stay crisp. */
export function LogoMark({ size = 36, tile = false }: { size?: number; tile?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src="/educonnect-mark.png" alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 object-contain" />;
  if (!tile) return img;
  return <span className="grid shrink-0 place-items-center rounded-xl bg-white shadow-sm" style={{ width: size + 10, height: size + 10 }}>{img}</span>;
}

/** EduConnect logo: diamond mark + wordmark. `dark` = white lettering for dark backgrounds. */
export function Logo({ dark = false, href = "/", tagline = true }: { dark?: boolean; href?: string; tagline?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="EduConnect home">
      <LogoMark size={dark ? 34 : 40} tile={dark} />
      <span className="flex flex-col leading-none">
        <span className="text-[1.35rem] font-extrabold tracking-[0.02em]"><span className={dark ? "text-white" : "text-ink-950"}>EDU</span><span className={dark ? "text-gold-400" : "text-[#0164d0]"}>CONNECT</span></span>
        {tagline && (
          <span className={`mt-1 text-[0.58rem] font-bold uppercase tracking-[0.24em] ${dark ? "text-gold-300" : "text-gold-600"}`}>
            Principals Connect AI
          </span>
        )}
      </span>
    </Link>
  );
}
