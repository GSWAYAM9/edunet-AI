"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MessageSquare, MoreHorizontal, Plus, Send, Share2, ThumbsUp, Trash2, X } from "lucide-react";
import { toggleFollow } from "@/app/dashboard/actions";

export type Media = { type: "image" | "video" | "youtube"; url: string; w?: number; h?: number };
export type Post = {
  id: number; user_id: string; kind: "post" | "article"; title: string | null; content: string; tag: string | null;
  media: Media[]; moderation: string; mod_reason?: string | null; created_at: string;
  name: string; image: string | null; designation: string | null; organization: string | null; role: string | null;
  likes: number; liked: boolean; comments: number; following: boolean;
};
type Comment = { id: number; body: string; created_at: string; user_id: string; name: string; image: string | null; designation: string | null; organization: string | null; moderation: string };

export function FeedAvatar({ name, image, size = 40 }: { name: string; image?: string | null; size?: number }) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 45% 38%)` }}>
      {initials || "?"}
    </span>
  );
}

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "now";
  const m = Math.round(s / 60); if (m < 60) return `${m}m`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h`;
  const d = Math.round(h / 24); if (d < 7) return `${d}d`;
  const w = Math.round(d / 7); if (d < 30) return `${w}w`;
  const mo = Math.round(d / 30); if (mo < 12) return `${mo}mo`;
  return `${Math.round(d / 365)}y`;
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return <>{parts.map((p, i) => (i % 2 === 1
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all font-medium text-ink-700 underline">{p}</a>
    : <span key={i}>{p}</span>))}</>;
}

/** Text clamped to a few lines with "…more", like LinkedIn. */
function MoreText({ text, lines }: { text: string; lines: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => { const el = ref.current; if (el) setOver(el.scrollHeight > el.clientHeight + 2); }, [text]);
  return (
    <div>
      <div ref={ref} className="whitespace-pre-line break-words text-[0.94rem] leading-relaxed text-ink-900/90"
        style={open ? undefined : { display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        <Linkified text={text} />
      </div>
      {over && !open && <button onClick={() => setOpen(true)} className="mt-0.5 text-sm font-semibold text-ink-900/55 hover:text-ink-900 hover:underline">…more</button>}
    </div>
  );
}

function MediaGrid({ media, onOpen }: { media: Media[]; onOpen: (i: number) => void }) {
  const m0 = media[0];
  if (!m0) return null;
  if (m0.type === "youtube") {
    return (
      <div className="aspect-video w-full bg-black">
        <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${m0.url}`} title="YouTube video" loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    );
  }
  if (m0.type === "video") {
    return <video src={m0.url} controls playsInline preload="metadata" className="max-h-[36rem] w-full bg-black" />;
  }
  const imgs = media.filter((m) => m.type === "image");
  const Img = ({ i, className }: { i: number; className: string }) => (
    <button type="button" onClick={() => onOpen(i)} className={`relative block overflow-hidden bg-paper ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imgs[i].url} alt="" loading="lazy" className="h-full w-full object-cover" />
      {i === 3 && imgs.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-2xl font-semibold text-white">+{imgs.length - 4}</span>}
    </button>
  );
  if (imgs.length === 1) {
    const r = imgs[0].w && imgs[0].h ? imgs[0].h / imgs[0].w : 0.75;
    return (
      <button type="button" onClick={() => onOpen(0)} className="block w-full bg-paper">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgs[0].url} alt="" loading="lazy" className="mx-auto max-h-[38rem] w-full object-contain" style={{ aspectRatio: `${1} / ${Math.min(Math.max(r, 0.5), 1.25)}` }} />
      </button>
    );
  }
  if (imgs.length === 2) return <div className="grid grid-cols-2 gap-0.5"><Img i={0} className="aspect-square" /><Img i={1} className="aspect-square" /></div>;
  if (imgs.length === 3) return <div className="grid grid-cols-2 gap-0.5"><Img i={0} className="row-span-2 h-full" /><Img i={1} className="aspect-square" /><Img i={2} className="aspect-square" /></div>;
  return <div className="grid grid-cols-2 gap-0.5">{[0, 1, 2, 3].map((i) => <Img key={i} i={i} className="aspect-square" />)}</div>;
}

function Lightbox({ media, start, onClose }: { media: Media[]; start: number; onClose: () => void }) {
  const imgs = media.filter((m) => m.type === "image");
  const [i, setI] = useState(start);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, imgs.length - 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0)); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [imgs.length, onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4" onClick={onClose}>
      <button aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X size={20} /></button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imgs[i]?.url} alt="" className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
      {imgs.length > 1 && (
        <div className="absolute bottom-5 flex gap-2" onClick={(e) => e.stopPropagation()}>
          {imgs.map((_, j) => <button key={j} aria-label={`Photo ${j + 1}`} onClick={() => setI(j)} className={`h-2.5 w-2.5 rounded-full ${j === i ? "bg-white" : "bg-white/40"}`} />)}
        </div>
      )}
    </div>
  );
}

function Comments({ post, me, onCount }: { post: Post; me: { id: string; name: string; image: string | null }; onCount: (n: number) => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch(`/api/posts/${post.id}/comments`).then((r) => r.json()).then((d) => setList(d.comments ?? [])).catch(() => setList([]));
  }, [post.id]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true); setErr("");
    const r = await fetch(`/api/posts/${post.id}/comments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.error ?? "Couldn't post your comment."); return; }
    const c: Comment = { id: d.id, body: body.trim(), created_at: d.created_at, user_id: me.id, name: me.name, image: me.image, designation: null, organization: null, moderation: d.underReview ? "flagged" : "ok" };
    const next = [...(list ?? []), c];
    setList(next); onCount(next.length); setBody("");
  }
  async function remove(id: number) {
    await fetch(`/api/posts/${post.id}/comments?comment=${id}`, { method: "DELETE" });
    const next = (list ?? []).filter((c) => c.id !== id);
    setList(next); onCount(next.length);
  }
  return (
    <div className="border-t border-ink-900/5 px-4 pb-4 pt-3">
      <form onSubmit={send} className="flex items-start gap-2">
        <FeedAvatar name={me.name} image={me.image} size={34} />
        <div className="flex flex-1 items-center gap-1 rounded-full border border-ink-900/15 pl-4 pr-1 focus-within:border-ink-900/40">
          <input value={body} onChange={(e) => setBody(e.target.value)} maxLength={1250} placeholder="Add a comment…" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" />
          {body.trim() && <button disabled={busy} className="rounded-full p-1.5 text-gold-600 hover:bg-paper disabled:opacity-50" aria-label="Post comment"><Send size={16} /></button>}
        </div>
      </form>
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      {list === null ? <p className="mt-3 text-xs text-ink-900/45">Loading comments…</p> : (
        <ul className="mt-3 space-y-3">
          {list.map((c) => (
            <li key={c.id} className="flex gap-2">
              <Link href={`/dashboard/people/${c.user_id}`}><FeedAvatar name={c.name} image={c.image} size={34} /></Link>
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-paper px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/dashboard/people/${c.user_id}`} className="text-sm font-semibold hover:underline">{c.name}</Link>
                    {(c.designation || c.organization) && <p className="truncate text-xs text-ink-900/50">{[c.designation, c.organization].filter(Boolean).join(" · ")}</p>}
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-ink-900/45">
                    {timeAgo(c.created_at)}
                    {(c.user_id === me.id || post.user_id === me.id) && <button onClick={() => remove(c.id)} aria-label="Delete comment" className="rounded p-0.5 hover:text-red-600"><Trash2 size={12} /></button>}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-sm"><Linkified text={c.body} /></p>
                {c.moderation !== "ok" && <p className="mt-1 text-xs text-amber-700">Only you can see this while it&apos;s reviewed.</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PostCard({ post: initial, me, onDeleted }: { post: Post; me: { id: string; name: string; image: string | null }; onDeleted?: (id: number) => void }) {
  const [post, setPost] = useState(initial);
  const [showComments, setShowComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const mine = post.user_id === me.id;

  async function like() {
    setPost((p) => ({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) }));
    const r = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (r.ok) { const d = await r.json(); setPost((p) => ({ ...p, liked: d.liked, likes: d.likes })); }
  }
  async function follow() {
    setPost((p) => ({ ...p, following: true }));
    const fd = new FormData(); fd.set("userId", post.user_id);
    await toggleFollow(fd).catch(() => {});
  }
  async function remove() {
    if (!confirm("Delete this post? This can't be undone.")) return;
    await fetch(`/api/posts?id=${post.id}`, { method: "DELETE" });
    onDeleted?.(post.id);
  }
  async function share() {
    const url = `${location.origin}/dashboard/posts/${post.id}`;
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { prompt("Copy this link", url); }
  }

  const headline = [post.designation, post.organization].filter(Boolean).join(" · ");
  return (
    <article className="card overflow-hidden p-0">
      <header className="flex items-start gap-3 px-4 pt-4">
        <Link href={`/dashboard/people/${post.user_id}`}><FeedAvatar name={post.name} image={post.image} size={48} /></Link>
        <div className="min-w-0 flex-1">
          <Link href={`/dashboard/people/${post.user_id}`} className="block truncate font-semibold leading-tight hover:underline">{post.name}</Link>
          {headline && <p className="truncate text-xs text-ink-900/55">{headline}</p>}
          <p className="text-xs text-ink-900/45">
            <Link href={`/dashboard/posts/${post.id}`} className="hover:underline">{timeAgo(post.created_at)}</Link>
            {post.tag && <> · {post.tag}</>}
            {post.kind === "article" && <> · Article</>}
          </p>
        </div>
        {!mine && !post.following && (
          <button onClick={follow} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold text-gold-600 hover:bg-gold-300/20"><Plus size={16} /> Follow</button>
        )}
        {mine && (
          <div className="relative shrink-0">
            <button onClick={() => setMenu((v) => !v)} aria-label="Post options" className="rounded-full p-1.5 text-ink-900/60 hover:bg-paper"><MoreHorizontal size={18} /></button>
            {menu && (
              <div className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-ink-900/10 bg-white py-1 shadow-lg">
                <button onClick={remove} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-paper"><Trash2 size={14} /> Delete post</button>
              </div>
            )}
          </div>
        )}
      </header>

      <div className="space-y-2 px-4 pb-3 pt-3">
        {post.kind === "article" && post.title && <h3 className="h-display text-xl font-semibold leading-snug">{post.title}</h3>}
        {post.content && <MoreText text={post.content} lines={post.kind === "article" ? 6 : 3} />}
        {post.moderation !== "ok" && <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">Under review — only you can see this post until an admin approves it.{post.mod_reason ? ` Reason: ${post.mod_reason}` : ""}</p>}
      </div>

      {post.media.length > 0 && <MediaGrid media={post.media} onOpen={setLightbox} />}

      {(post.likes > 0 || post.comments > 0) && (
        <div className="flex items-center justify-between px-4 pt-2 text-xs text-ink-900/55">
          <span>{post.likes > 0 && <span className="inline-flex items-center gap-1"><span className="grid h-4 w-4 place-items-center rounded-full bg-gold-500 text-white"><ThumbsUp size={9} /></span>{post.likes}</span>}</span>
          {post.comments > 0 && <button onClick={() => setShowComments(true)} className="hover:text-ink-900 hover:underline">{post.comments} comment{post.comments === 1 ? "" : "s"}</button>}
        </div>
      )}
      <div className="mx-3 mt-2 grid grid-cols-3 border-t border-ink-900/10 py-1">
        <button onClick={like} className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold hover:bg-paper ${post.liked ? "text-gold-600" : "text-ink-900/65"}`}>
          <ThumbsUp size={18} fill={post.liked ? "currentColor" : "none"} /> Like
        </button>
        <button onClick={() => setShowComments((v) => !v)} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-ink-900/65 hover:bg-paper">
          <MessageSquare size={18} /> Comment
        </button>
        <button onClick={share} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-ink-900/65 hover:bg-paper">
          <Share2 size={18} /> {copied ? "Link copied" : "Share"}
        </button>
      </div>
      {showComments && <Comments post={post} me={me} onCount={(n) => setPost((p) => ({ ...p, comments: n }))} />}
      {lightbox !== null && <Lightbox media={post.media} start={lightbox} onClose={() => setLightbox(null)} />}
    </article>
  );
}
