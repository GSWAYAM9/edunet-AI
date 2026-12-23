"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, LogOut, Menu, Settings, ShieldCheck, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/ui";
import { ROLES } from "@/lib/modules";
import { navFor, type NavItem } from "@/lib/nav";
import { signOut } from "@/lib/auth-client";

type U = { name: string; email: string; image: string | null; role: string; organization: string | null };

export function Sidebar({ user, isAdmin = false, unread = 0 }: { user: U; isAdmin?: boolean; unread?: number }) {
  const path = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { main, more } = navFor(user.role);
  const [showMore, setShowMore] = useState(false);
  useEffect(() => setOpen(false), [path, sp]);

  const here = `${path}${sp.get("tab") ? `?tab=${sp.get("tab")}` : ""}`;
  const isActive = (href: string) => {
    if (href === "/dashboard") return path === "/dashboard";
    if (href.includes("?")) return here === href;
    // A plain link is active on its page unless a more specific "?tab=" link for that page is active.
    const exact = [...main, ...more].some((i) => i.href.includes("?") && i.href === here);
    return !exact && (path === href || path.startsWith(href + "/"));
  };
  const roleLabel = ROLES.find((r) => r.value === user.role)?.label.split(" /")[0] ?? "Member";

  const item = (i: NavItem) => {
    const active = isActive(i.href);
    return (
      <Link key={i.href + i.label} href={i.href}
        className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>
        <i.icon size={17} /> <span className="flex-1 truncate">{i.label}</span>
        {i.badge === "notifications" && unread > 0 && <span className="rounded-full bg-gold-500 px-1.5 py-px text-[0.65rem] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        {i.ai && !active && <span className="rounded bg-white/10 px-1 py-px text-[0.55rem] font-bold tracking-wide text-gold-300">AI</span>}
      </Link>
    );
  };

  async function logout() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  const nav = (
    <div className="flex h-full flex-col bg-ink-900 px-4 py-5">
      <div className="px-2"><Logo dark href="/dashboard" /></div>
      <nav className="mt-7 flex-1 space-y-0.5 overflow-y-auto pr-1">
        {main.map(item)}
        <button onClick={() => setShowMore((s) => !s)} className="mt-3 flex w-full items-center gap-2 px-3 pb-1 pt-3 text-[0.62rem] font-bold uppercase tracking-[0.2em] text-white/40 hover:text-white/70">
          More <ChevronDown size={12} className={`transition ${showMore ? "rotate-180" : ""}`} />
        </button>
        {showMore && more.map(item)}
        <div className="pt-3">
          {item({ href: "/dashboard/profile", label: "Settings", icon: Settings })}
          {isAdmin && item({ href: "/dashboard/admin", label: "Admin", icon: ShieldCheck })}
        </div>
      </nav>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
        <Link href="/dashboard/profile" className="flex min-w-0 flex-1 items-center gap-3" title="My profile">
          <Avatar name={user.name} image={user.image} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs text-white/50">{roleLabel}{user.organization ? ` · ${user.organization}` : ""}</p>
          </div>
        </Link>
        <button onClick={logout} title="Sign out" className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">{nav}</aside>
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-ink-900 px-4 py-3 lg:hidden">
        <Logo dark href="/dashboard" />
        <button onClick={() => setOpen(true)} className="relative rounded-lg p-2 text-white" aria-label="Open menu">
          <Menu size={22} />
          {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-gold-500" />}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72">
            {nav}
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-white/70" aria-label="Close menu"><X size={20} /></button>
          </div>
        </div>
      )}
    </>
  );
}
