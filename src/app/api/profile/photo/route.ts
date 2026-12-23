import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { query } from "@/lib/db";

const MAX_BYTES = 600 * 1024;

function sniff(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

/** Upload (POST { image: "data:image/jpeg;base64,..." }) or remove (DELETE) your profile photo / logo. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { image?: string };
  const m = typeof body.image === "string" ? body.image.match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m) return NextResponse.json({ error: "Please choose a JPG, PNG or WebP image." }, { status: 400 });
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: "That image is too large. Please choose a smaller one." }, { status: 413 });
  const mime = sniff(buf);
  if (!mime) return NextResponse.json({ error: "That file isn't a valid image." }, { status: 400 });
  const id = session.user.id;
  await query(
    `INSERT INTO user_photos (user_id, mime, data, updated_at) VALUES ($1,$2,$3,now())
     ON CONFLICT (user_id) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, updated_at=now()`, [id, mime, buf]);
  const url = `/api/avatar/${id}?v=${Date.now()}`;
  await query(`UPDATE "user" SET image=$2, "updatedAt"=now() WHERE id=$1`, [id, url]);
  revalidatePath("/dashboard", "layout");
  return NextResponse.json({ image: url });
}

export async function DELETE() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  await query(`DELETE FROM user_photos WHERE user_id=$1`, [session.user.id]);
  await query(`UPDATE "user" SET image=NULL, "updatedAt"=now() WHERE id=$1`, [session.user.id]);
  revalidatePath("/dashboard", "layout");
  return NextResponse.json({ image: null });
}
