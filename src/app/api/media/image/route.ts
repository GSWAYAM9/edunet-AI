import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

const MAX_BYTES = 1_500_000;

function sniff(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (b.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "image/gif";
  return null;
}

/** Uploads one post photo (already resized in the browser). Body: { image: dataURL, w, h }. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM post_images WHERE user_id=$1 AND created_at > now() - interval '1 hour'`, [session.user.id]);
  if ((recent?.n ?? 0) >= 60) return NextResponse.json({ error: "You've uploaded a lot of photos this hour. Please try again later." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { image?: string; w?: number; h?: number };
  const m = typeof b.image === "string" ? b.image.match(/^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m) return NextResponse.json({ error: "Please choose a JPG, PNG, WebP or GIF image." }, { status: 400 });
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: "That photo is too large." }, { status: 413 });
  const mime = sniff(buf);
  if (!mime) return NextResponse.json({ error: "That file isn't a valid image." }, { status: 400 });
  const id = randomBytes(12).toString("base64url");
  const w = Number.isInteger(b.w) && b.w! > 0 && b.w! < 10000 ? b.w! : null;
  const h = Number.isInteger(b.h) && b.h! > 0 && b.h! < 10000 ? b.h! : null;
  await query(`INSERT INTO post_images (id, user_id, mime, data, width, height) VALUES ($1,$2,$3,$4,$5,$6)`, [id, session.user.id, mime, buf, w, h]);
  return NextResponse.json({ type: "image", url: `/api/media/${id}`, w, h });
}
