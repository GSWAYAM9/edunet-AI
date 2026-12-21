import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdminEmail } from "@/lib/admin";
import { unreadCount } from "@/lib/notify";
import { Flash } from "@/components/Flash";
import { Sidebar } from "./Sidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.user.onboarded) redirect("/onboarding");
  const u = session.user;
  const unread = await unreadCount(u.id).catch(() => 0);

  return (
    <div className="min-h-screen lg:pl-72">
      <Suspense>
        <Sidebar
          user={{ name: u.name, email: u.email, image: u.image ?? null, role: u.role ?? "principal", organization: u.organization ?? null }}
          isAdmin={isAdminEmail(u.email)}
          unread={unread}
        />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 lg:px-10 lg:pt-10">
        <Suspense><Flash /></Suspense>
        {children}
      </main>
    </div>
  );
}
