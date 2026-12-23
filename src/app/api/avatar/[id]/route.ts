import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Serves a member's uploaded profile photo / logo. URLs carry ?v=<timestamp>, so they can be cached for a long time. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await queryOne<{ mime: string; data: Buffer }>(`SELECT mime, data FROM user_photos WHERE user_id=$1`, [id.slice(0, 64)]);
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "content-type": row.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
