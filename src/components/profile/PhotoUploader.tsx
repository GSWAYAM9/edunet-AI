"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, LoaderCircle, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui";

/** Crops to a centred square and shrinks to 512px JPEG in the browser, so uploads stay small. */
async function toSquareJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bmp.width, bmp.height);
  const size = Math.min(512, side);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, size, size); // transparent logos get a white background
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.88);
}

export function PhotoUploader({ name, image, isLogo }: { name: string; image: string | null; isLogo: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [src, setSrc] = useState(image);

  async function upload(file?: File) {
    if (!file) return;
    setErr("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setErr("Choose a JPG, PNG or WebP image.");
    if (file.size > 15 * 1024 * 1024) return setErr("That image is over 15 MB.");
    setBusy(true);
    try {
      const data = await toSquareJpeg(file);
      const r = await fetch("/api/profile/photo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: data }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Upload failed.");
      setSrc(j.image);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true); setErr("");
    await fetch("/api/profile/photo", { method: "DELETE" });
    setSrc(null); setBusy(false); router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={() => input.current?.click()} disabled={busy}
        className="group relative rounded-full ring-4 ring-white" aria-label={`Upload ${isLogo ? "logo" : "photo"}`}>
        <Avatar name={name} image={src} size={128} />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-ink-900/55 text-white opacity-0 transition group-hover:opacity-100">
          {busy ? <LoaderCircle className="animate-spin" /> : <Camera />}
        </span>
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn-ghost btn-sm"><Camera size={13} /> {src ? "Change" : "Upload"} {isLogo ? "logo" : "photo"}</button>
        {src && <button type="button" onClick={remove} disabled={busy} className="btn-ghost btn-sm" aria-label="Remove photo"><Trash2 size={13} /></button>}
      </div>
      {err && <p className="text-xs text-red-700">{err}</p>}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
    </div>
  );
}
