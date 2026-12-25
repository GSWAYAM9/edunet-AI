import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Serves a photo attached to a post. Ids are random and never reused, so responses cache for a year. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id)) return new Response("Not found", { status: 404 });
  const row = await queryOne<{ mime: string; data: Buffer }>(`SELECT mime, data FROM post_images WHERE id=$1`, [id]);
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" },
  });
}
