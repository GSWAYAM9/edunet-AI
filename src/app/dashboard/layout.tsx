import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Sidebar } from "./Sidebar";
import { isAdminEmail } from "@/lib/admin";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.user.onboarded) redirect("/onboarding");
  const u = session.user;

  return (
    <div className="min-h-screen lg:pl-72">
      <Sidebar user={{ name: u.name, email: u.email, image: u.image ?? null, role: u.role ?? "principal", organization: u.organization ?? null }} isAdmin={isAdminEmail(u.email)} />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
