"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Grid3x3, LogOut, Search, Settings, ShieldCheck, UserRound, X } from "lucide-react";
import { Avatar } from "@/components/ui";
import { ROLES } from "@/lib/modules";
import { topNavFor, type NavItem } from "@/lib/nav";

/** External links (e.g. MyTuty) open in a new tab. */
const ext = (href: string) => (/^https?:\/\//.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});
import { signOut } from "@/lib/auth-client";

type U = { id: string; name: string; email: string; image: string | null; role: string; organization: string | null; designation: string | null };

/** Closes a popover when clicking outside it or pressing Escape. */
function useDismiss(open: boolean, close: () => void) {
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null); // the same menu is rendered for desktop and for mobile
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!a.current?.contains(t) && !b.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return [a, b] as const;
}

export function TopNav({ user, isAdmin = false, unread = 0 }: { user: U; isAdmin?: boolean; unread?: number }) {
  const path = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const { primary, rest, all } = topNavFor(user.role);
  const [me, setMe] = useState(false);
  const [grid, setGrid] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [meRef, meRefMobile] = useDismiss(me, () => setMe(false));
  const [gridRef, gridRefMobile] = useDismiss(grid, () => setGrid(false));
  useEffect(() => { setMe(false); setGrid(false); setMobileSearch(false); }, [path, sp]);

  const here = `${path}${sp.get("tab") ? `?tab=${sp.get("tab")}` : ""}`;
  const isActive = (href: string) => {
    if (href === "/dashboard") return path === "/dashboard";
    if (href.includes("?")) return here === href;
    const exact = all.some((i) => i.href.includes("?") && i.href === here);
    return !exact && (path === href || path.startsWith(href + "/"));
  };
  const roleLabel = ROLES.find((r) => r.value === user.role)?.label.split(" /")[0] ?? "Member";
  const gridActive = rest.some((i) => isActive(i.href));

  async function logout() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  const badge = (i: NavItem) => i.badge === "notifications" && unread > 0 && (
    <span className="absolute -top-1 left-1/2 ml-1.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[0.6rem] font-bold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>
  );

  const searchForm = (
    <form action="/dashboard/network" className="relative w-full" role="search">
      <input type="hidden" name="tab" value="people" />
      <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-900/45" />
      <input name="q" placeholder="Search people, schools, cities…" aria-label="Search members"
        className="h-10 w-full rounded-full bg-paper-2 pl-10 pr-4 text-sm outline-none ring-gold-500/50 placeholder:text-ink-900/45 focus:bg-white focus:ring-2" />
    </form>
  );

  const gridPanel = grid && (
    <div className="absolute right-0 top-full mt-2 w-[min(92vw,26rem)] rounded-2xl bg-white p-4 shadow-xl ring-1 ring-ink-900/10">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-ink-900/50">All features</p>
      <div className="grid grid-cols-3 gap-1.5">
        {rest.map((i) => (
          <Link key={i.href + i.label} href={i.href} {...ext(i.href)}
            className={`relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-medium transition ${isActive(i.href) ? "bg-gold-300/20 text-ink-900" : "text-ink-900/75 hover:bg-paper"}`}>
            <i.icon size={20} className={isActive(i.href) ? "text-gold-600" : "text-ink-700"} />
            <span className="leading-tight">{i.label}</span>
            {i.ai && <span className="absolute right-1.5 top-1.5 rounded bg-gold-300/30 px-1 text-[0.5rem] font-bold text-gold-600">AI</span>}
          </Link>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-ink-900/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-3 sm:px-6">
          <Link href="/dashboard" className="shrink-0" aria-label="EduConnect home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/educonnect-logo.png" alt="EduConnect" width={1079} height={156} className="hidden h-6 w-auto sm:block" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.png" alt="EduConnect" width={36} height={36} className="h-9 w-9 rounded-lg sm:hidden" />
          </Link>
          <div className="hidden min-w-0 max-w-xs flex-1 md:block lg:max-w-sm">{searchForm}</div>
          <button onClick={() => setMobileSearch((s) => !s)} className="ml-auto rounded-full p-2 text-ink-900/70 md:hidden" aria-label="Search">
            {mobileSearch ? <X size={20} /> : <Search size={20} />}
          </button>

          {/* Desktop: icon-over-label items, like LinkedIn */}
          <nav className="ml-auto hidden h-full items-stretch md:flex" aria-label="Main">
            {primary.map((i) => {
              const active = isActive(i.href);
              return (
                <Link key={i.href} href={i.href} {...ext(i.href)} title={i.label}
                  className={`relative flex w-[4.75rem] flex-col items-center justify-center gap-0.5 border-b-2 text-[0.7rem] transition lg:w-[5.5rem] ${active ? "border-ink-900 text-ink-900" : "border-transparent text-ink-900/55 hover:text-ink-900"}`}>
                  <span className="relative"><i.icon size={22} strokeWidth={active ? 2.2 : 1.8} />{badge(i)}</span>
                  <span className="max-w-full truncate px-1">{i.label}</span>
                </Link>
              );
            })}
            <div ref={meRef} className="relative flex">
              <button onClick={() => setMe((m) => !m)} aria-expanded={me}
                className={`flex w-[4.75rem] flex-col items-center justify-center gap-0.5 border-b-2 text-[0.7rem] lg:w-[5.5rem] ${path.startsWith("/dashboard/profile") ? "border-ink-900 text-ink-900" : "border-transparent text-ink-900/55 hover:text-ink-900"}`}>
                <Avatar name={user.name} image={user.image} size={24} />
                <span className="flex items-center">Me <ChevronDown size={12} /></span>
              </button>
              {me && <MeMenu user={user} roleLabel={roleLabel} isAdmin={isAdmin} logout={logout} />}
            </div>
            <div ref={gridRef} className="relative flex border-l border-ink-900/10 pl-1">
              <button onClick={() => setGrid((g) => !g)} aria-expanded={grid}
                className={`flex w-[4.75rem] flex-col items-center justify-center gap-0.5 border-b-2 text-[0.7rem] lg:w-[5.5rem] ${gridActive ? "border-ink-900 text-ink-900" : "border-transparent text-ink-900/55 hover:text-ink-900"}`}>
                <Grid3x3 size={22} strokeWidth={1.8} />
                <span className="flex items-center">More <ChevronDown size={12} /></span>
              </button>
              {gridPanel}
            </div>
          </nav>

          {/* Mobile: avatar opens the Me menu */}
          <div ref={meRefMobile} className="relative md:hidden">
            <button onClick={() => setMe((m) => !m)} aria-label="Me" className="rounded-full"><Avatar name={user.name} image={user.image} size={34} /></button>
            {me && <MeMenu user={user} roleLabel={roleLabel} isAdmin={isAdmin} logout={logout} />}
          </div>
        </div>
        {mobileSearch && <div className="border-t border-ink-900/10 px-3 py-2 md:hidden">{searchForm}</div>}
      </header>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-ink-900/10 bg-white md:hidden" aria-label="Main">
        {primary.slice(0, 5).map((i) => {
          const active = isActive(i.href);
          return (
            <Link key={i.href} href={i.href} {...ext(i.href)}
              className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.62rem] ${active ? "text-ink-900" : "text-ink-900/55"}`}>
              <span className="relative"><i.icon size={21} strokeWidth={active ? 2.2 : 1.8} />{badge(i)}</span>
              <span className="truncate">{i.label}</span>
              {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-ink-900" />}
            </Link>
          );
        })}
        <div ref={gridRefMobile} className="relative flex flex-1">
          <button onClick={() => setGrid((g) => !g)} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.62rem] ${gridActive || primary.slice(5).some((i) => isActive(i.href)) ? "text-ink-900" : "text-ink-900/55"}`}>
            <Grid3x3 size={21} strokeWidth={1.8} /><span>More</span>
          </button>
          {grid && (
            <div className="fixed inset-x-2 bottom-16 max-h-[70vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl ring-1 ring-ink-900/10">
              <div className="grid grid-cols-3 gap-1.5">
                {[...primary.slice(5), ...rest].map((i) => (
                  <Link key={i.href + i.label} href={i.href} {...ext(i.href)} className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-xs font-medium ${isActive(i.href) ? "bg-gold-300/20" : "hover:bg-paper"}`}>
                    <i.icon size={20} className="text-ink-700" /><span className="leading-tight">{i.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}

function MeMenu({ user, roleLabel, isAdmin, logout }: { user: U; roleLabel: string; isAdmin: boolean; logout: () => void }) {
  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-ink-900/10">
      <div className="flex items-center gap-3 p-3">
        <Avatar name={user.name} image={user.image} size={52} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="line-clamp-2 text-xs text-ink-900/60">{[user.designation ?? roleLabel, user.organization].filter(Boolean).join(" at ")}</p>
        </div>
      </div>
      <Link href="/dashboard/profile" className="mx-2 mb-2 block rounded-full py-1.5 text-center text-sm font-semibold text-ink-700 ring-1 ring-ink-700 hover:bg-paper">View profile</Link>
      <div className="border-t border-ink-900/10 pt-1">
        <Link href={`/dashboard/people/${user.id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper"><UserRound size={16} /> How others see you</Link>
        <Link href="/dashboard/profile#settings" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper"><Settings size={16} /> Settings</Link>
        {isAdmin && <Link href="/dashboard/admin" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper"><ShieldCheck size={16} /> Admin</Link>}
        <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper"><LogOut size={16} /> Sign out</button>
      </div>
    </div>
  );
}
