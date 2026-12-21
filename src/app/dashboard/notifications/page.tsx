import Link from "next/link";
import { Bell } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, PageHeader, fmtDateTime } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { markNotificationsRead } from "../actions";

export const metadata = { title: "Notifications – Principals Connect AI" };

const ICON: Record<string, string> = {
  message: "💬", follow: "🤝", application: "📄", application_status: "📋", job_match: "✨", requirement_match: "🛒",
  quotation: "🧾", quotation_status: "🧾", offer: "🏷️", free_item_claim: "🎁", free_item_status: "🎁", event_rsvp: "📅", moderation: "🛡️",
};

export default async function NotificationsPage() {
  const u = await requireUser();
  const rows = await query<{ id: number; kind: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string }>(
    `SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, [u.id]);
  const unread = rows.filter((r) => !r.read).length;
  return (
    <>
      <PageHeader icon={Bell} accent="bg-ink-900" title="Notifications" subtitle="Messages, applications, matches, quotations and more.">
        {unread > 0 && (
          <form action={markNotificationsRead}><SubmitButton className="btn-ghost">Mark all as read</SubmitButton></form>
        )}
      </PageHeader>
      {rows.length === 0 ? <Empty title="You're all caught up" hint="New activity will show up here." /> : (
        <div className="card divide-y divide-ink-900/5">
          {rows.map((n) => {
            const inner = (
              <div className={`flex gap-3 px-5 py-4 ${n.read ? "" : "bg-gold-300/10"}`}>
                <span className="text-lg leading-6">{ICON[n.kind] ?? "🔔"}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.read ? "" : "font-semibold"}`}>{n.title}</p>
                  {n.body && <p className="truncate text-sm text-ink-900/60">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-ink-900/40">{fmtDateTime(n.created_at)}</p>
                </div>
                {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-500" />}
              </div>
            );
            return n.link ? <Link key={n.id} href={n.link} className="block hover:bg-paper">{inner}</Link> : <div key={n.id}>{inner}</div>;
          })}
        </div>
      )}
    </>
  );
}
