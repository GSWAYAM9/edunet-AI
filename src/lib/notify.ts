import "server-only";
import { query } from "./db";

export type NotificationKind =
  | "message" | "follow" | "application" | "application_status" | "job_match"
  | "requirement_match" | "quotation" | "quotation_status" | "offer" | "free_item_claim" | "free_item_status"
  | "event_rsvp" | "moderation";

/** In-app notification. Never throws: a failed notification must not break the action that caused it. */
export async function notify(userId: string, kind: NotificationKind, title: string, body?: string | null, link?: string | null) {
  try {
    await query(`INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1,$2,$3,$4,$5)`, [
      userId, kind, title.slice(0, 200), body?.slice(0, 500) ?? null, link ?? null,
    ]);
  } catch (e) {
    console.error("notify failed", (e as Error).message);
  }
}

export async function notifyMany(userIds: string[], kind: NotificationKind, title: string, body?: string | null, link?: string | null) {
  const ids = [...new Set(userIds)].slice(0, 200);
  if (!ids.length) return;
  try {
    await query(
      `INSERT INTO notifications (user_id, kind, title, body, link) SELECT unnest($1::text[]), $2, $3, $4, $5`,
      [ids, kind, title.slice(0, 200), body?.slice(0, 500) ?? null, link ?? null],
    );
  } catch (e) {
    console.error("notifyMany failed", (e as Error).message);
  }
}

export async function unreadCount(userId: string) {
  const [r] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND NOT read`, [userId]);
  return r?.n ?? 0;
}
