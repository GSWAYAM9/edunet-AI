"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Home, LogOut, Menu, Settings, ShieldCheck, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/ui";
import { MODULES, ROLES } from "@/lib/modules";
import { signOut } from "@/lib/auth-client";

type U = { name: string; email: string; image: string | null; role: string; organization: string | null };

export function Sidebar({ user, isAdmin = false }: { user: U; isAdmin?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const roleLabel = ROLES.find((r) => r.value === user.role)?.label.split(" /")[0] ?? "Member";
  const item = (href: string, label: string, Icon: React.ComponentType<{ size?: number }>, highlight = false) => {
    const active = href === "/dashboard" ? path === href : path.startsWith(href);
    return (
      <Link key={href} href={href}
        className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
          active ? "bg-white/10 text-white" : highlight ? "text-gold-300 hover:bg-white/5" : "text-white/65 hover:bg-white/5 hover:text-white"}`}>
        <Icon size={17} /> {label}
        {highlight && !active && <span className="ml-auto rounded-full bg-gold-500 px-1.5 py-px text-[0.6rem] font-bold text-ink-950">AI</span>}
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
      <nav className="mt-8 flex-1 space-y-0.5 overflow-y-auto pr-1">
        {item("/dashboard", "Overview", Home)}
        {item("/dashboard/assistant", "AI Assistant", MODULES[0].icon, true)}
        <p className="px-3 pb-1 pt-5 text-[0.62rem] font-bold uppercase tracking-[0.2em] text-white/35">Modules</p>
        {MODULES.slice(1).map((m) => item(`/dashboard/${m.slug}`, m.name, m.icon))}
        <p className="px-3 pb-1 pt-5 text-[0.62rem] font-bold uppercase tracking-[0.2em] text-white/35">Account</p>
        {item("/dashboard/profile", "Profile & settings", Settings)}
        {isAdmin && item("/dashboard/admin", "Admin", ShieldCheck)}
      </nav>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
        <Avatar name={user.name} image={user.image} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-white/50">{roleLabel}{user.organization ? ` · ${user.organization}` : ""}</p>
        </div>
        <button onClick={logout} title="Sign out" className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">{nav}</aside>
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-ink-900 px-4 py-3 lg:hidden">
        <Logo dark href="/dashboard" />
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-white" aria-label="Open menu"><Menu size={22} /></button>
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
