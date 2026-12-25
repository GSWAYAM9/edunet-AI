import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdminEmail } from "@/lib/admin";
import { unreadCount } from "@/lib/notify";
import { Flash } from "@/components/Flash";
import { TopNav } from "./TopNav";
import { VendorRobot } from "@/components/VendorRobot";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.user.onboarded) redirect("/onboarding");
  const u = session.user;
  const unread = await unreadCount(u.id).catch(() => 0);

  return (
    <div className="min-h-screen">
      <Suspense>
        <TopNav
          user={{ id: u.id, name: u.name, email: u.email, image: u.image ?? null, role: u.role ?? "principal", organization: u.organization ?? null, designation: u.designation ?? null }}
          isAdmin={isAdminEmail(u.email)}
          unread={unread}
        />
      </Suspense>
      <main className="mx-auto max-w-7xl px-3 pb-24 pt-20 sm:px-6 md:pb-16 md:pt-24">
        <Suspense><Flash /></Suspense>
        {children}
      </main>
      {u.role === "vendor" && <VendorRobot firstName={u.name.split(" ")[0]} />}
    </div>
  );
}
