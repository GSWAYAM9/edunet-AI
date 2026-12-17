import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { SubmitButton } from "./SubmitButton";

export function PageHeader({ icon: Icon, title, subtitle, accent = "bg-ink-900", children }: {
  icon: LucideIcon; title: string; subtitle: string; accent?: string; children?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-4">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white ${accent}`}><Icon size={22} /></span>
        <div>
          <h1 className="h-display text-3xl font-semibold">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-900/60">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function Tabs({ base, current, tabs }: { base: string; current: string; tabs: { id: string; label: string }[] }) {
  return (
    <div className="mb-6 flex gap-1 overflow-x-auto rounded-full bg-white p-1 ring-1 ring-ink-900/[0.07] sm:w-fit">
      {tabs.map((t) => (
        <Link key={t.id} href={`${base}?tab=${t.id}`}
          className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition ${current === t.id ? "bg-ink-900 text-white" : "text-ink-900/65 hover:text-ink-900"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="card grid place-items-center px-6 py-14 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-ink-900/55">{hint}</p>}
    </div>
  );
}

/** Collapsible form panel (no client JS needed). */
export function FormPanel({ title, action, children, submit = "Save", open = false }: {
  title: string; action: (fd: FormData) => Promise<void>; children: React.ReactNode; submit?: string; open?: boolean;
}) {
  return (
    <details className="card group mb-6 overflow-hidden" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold">
        {title}
        <span className="grid h-7 w-7 place-items-center rounded-full bg-paper text-lg leading-none transition group-open:rotate-45">+</span>
      </summary>
      <form action={action} className="grid gap-4 border-t border-ink-900/5 p-5 sm:grid-cols-2">
        {children}
        <div className="sm:col-span-2"><SubmitButton>{submit}</SubmitButton></div>
      </form>
    </details>
  );
}

export function Field({ label, children, full = false }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-900/50">{label}</p>
      <p className="h-display mt-2 text-3xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-900/50">{hint}</p>}
    </div>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <form className="card mb-6 flex flex-wrap items-end gap-3 p-4">
      {children}
      <button className="btn-primary">Filter</button>
    </form>
  );
}

export function Avatar({ name, image, size = 40 }: { name: string; image?: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 45% 38%)` }}>
      {initials || "?"}
    </span>
  );
}

/** Times render on the server, so use a fixed display time zone (set APP_TIMEZONE to change). */
export const TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";
export const fmtDate = (d: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) : "—";
export const fmtDateTime = (d: string | Date) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
export const fmtDay = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", timeZone: TZ });
export const fmtMon = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { month: "short", timeZone: TZ });
export const money = (n: number | string) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
