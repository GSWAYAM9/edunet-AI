import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ProfileView } from "@/components/profile/ProfileView";
import { Activity } from "@/components/profile/Activity";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await queryOne<{ name: string }>(`SELECT name FROM "user" WHERE id=$1`, [id.slice(0, 64)]);
  return { title: `${u?.name ?? "Member"} – EduConnect` };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const exists = await queryOne<{ id: string }>(`SELECT id FROM "user" WHERE id=$1`, [id.slice(0, 64)]);
  if (!exists) notFound();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/dashboard/connections" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900/60 hover:text-ink-900"><ArrowLeft size={15} /> Connections</Link>
      <ProfileView userId={exists.id} viewerId={me.id} preview />
      {exists.id === me.id && <p className="text-center text-sm text-ink-900/55">This is how other members see your profile. <Link href="/dashboard/profile" className="font-semibold text-ink-700 hover:underline">Edit it</Link></p>}
      <Activity userId={exists.id} me={{ id: me.id, name: me.name, image: me.image ?? null }} />
    </div>
  );
}
