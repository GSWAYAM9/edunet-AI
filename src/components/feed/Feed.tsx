"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, FileText, ImageIcon, Loader2, PlaySquare, RefreshCw, X } from "lucide-react";
import { FeedAvatar, PostCard, type Media, type Post } from "./PostCard";
import { NewsCard, type News } from "./NewsCard";

type Me = { id: string; name: string; image: string | null; headline?: string | null };
type Mode = "post" | "article";
const TAGS = ["Leadership", "Academics", "Technology", "Wellbeing", "Admissions", "Events", "Question", "Hiring", "Products"];
const MAX_PHOTOS = 6;

/** Resizes a photo in the browser (max 1600px, JPEG) so uploads stay small. */
async function shrink(file: File): Promise<{ data: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions).catch(() => null);
  if (!bmp) throw new Error("That file isn't an image we can read.");
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  let q = 0.85, data = c.toDataURL("image/jpeg", q);
  while (data.length > 1_900_000 && q > 0.4) { q -= 0.15; data = c.toDataURL("image/jpeg", q); }
  return { data, w, h };
}

function ComposerModal({ me, mode: initialMode, focus, onClose, onPosted }: { me: Me; mode: Mode; focus?: "photo" | "video"; onClose: () => void; onPosted: (msg?: string) => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [tag, setTag] = useState("");
  const [media, setMedia] = useState<Media[]>([]);
  const [uploading, setUploading] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [videoEnabled, setVideoEnabled] = useState<boolean | null>(null);
  const [showYt, setShowYt] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  useEffect(() => { fetch("/api/media/video").then((r) => r.json()).then((d) => setVideoEnabled(Boolean(d.enabled))).catch(() => setVideoEnabled(false)); }, []);
  useEffect(() => {
    if (focus === "photo") setTimeout(() => photoRef.current?.click(), 50);
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [focus, onClose]);
  useEffect(() => { if (focus === "video" && videoEnabled !== null) { if (videoEnabled) videoRef.current?.click(); else setShowYt(true); } }, [focus, videoEnabled]);

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setErr("");
    const room = MAX_PHOTOS - media.filter((m) => m.type === "image").length;
    const list = [...files].slice(0, room);
    if (media.some((m) => m.type !== "image")) setMedia([]);
    for (const [n, f] of list.entries()) {
      setUploading(`Uploading photo ${n + 1} of ${list.length}…`);
      try {
        const s = await shrink(f);
        const r = await fetch("/api/media/image", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: s.data, w: s.w, h: s.h }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Upload failed.");
        setMedia((m) => [...m.filter((x) => x.type === "image"), d]);
      } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); break; }
    }
    setUploading("");
  }

  async function addVideo(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setErr("");
    if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) { setErr("Please choose an MP4, WebM or MOV video."); return; }
    if (f.size > 200 * 1024 * 1024) { setErr("Videos can be up to 200 MB."); return; }
    try {
      const { upload } = await import("@vercel/blob/client");
      setUploading("Uploading video… 0%");
      const ext = f.type === "video/webm" ? "webm" : f.type === "video/quicktime" ? "mov" : "mp4";
      const blob = await upload(`posts/${me.id}/video.${ext}`, f, {
        access: "public", handleUploadUrl: "/api/media/video", contentType: f.type,
        multipart: f.size > 20 * 1024 * 1024,
        onUploadProgress: (p) => setUploading(`Uploading video… ${Math.round(p.percentage)}%`),
      });
      setMedia([{ type: "video", url: blob.url }]);
    } catch (e) { setErr(e instanceof Error ? e.message : "Video upload failed."); }
    setUploading("");
  }

  async function submit() {
    setBusy(true); setErr("");
    const r = await fetch("/api/posts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: mode, title, content: text, tag, media }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.error ?? "Couldn't post. Please try again."); return; }
    onPosted(d.underReview ? "Posted. It will appear to others after a quick review." : undefined);
  }

  const canPost = !busy && !uploading && (mode === "article" ? title.trim().length > 0 && text.trim().length >= 20 : text.trim().length > 0 || media.length > 0);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink-950/60 sm:items-start sm:p-6 sm:pt-[8vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-ink-900/10 px-5 py-4">
          <FeedAvatar name={me.name} image={me.image} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{me.name}</p>
            <div className="mt-0.5 flex gap-1 text-xs">
              {(["post", "article"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`rounded-full px-2.5 py-0.5 font-semibold ${mode === m ? "bg-ink-900 text-white" : "bg-paper text-ink-900/60"}`}>{m === "post" ? "Post" : "Article"}</button>
              ))}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-ink-900/60 hover:bg-paper"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {mode === "article" && (
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="Headline" className="h-display w-full text-2xl font-semibold outline-none placeholder:text-ink-900/30" />
          )}
          <textarea autoFocus={focus === undefined} value={text} onChange={(e) => setText(e.target.value)} maxLength={mode === "article" ? 20000 : 3000}
            rows={mode === "article" ? 12 : 6}
            placeholder={mode === "article" ? "Write your article…" : "What do you want to talk about?"}
            className="w-full resize-none text-[0.98rem] leading-relaxed outline-none placeholder:text-ink-900/40" />

          {media.length > 0 && (
            media[0].type === "video" ? (
              <div className="relative">
                <video src={media[0].url} controls className="max-h-72 w-full rounded-xl bg-black" />
                <button onClick={() => setMedia([])} aria-label="Remove video" className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"><X size={14} /></button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {media.map((m, i) => (
                  <div key={m.url} className="relative aspect-square overflow-hidden rounded-xl bg-paper">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.url} alt="" className="h-full w-full object-cover" />
                    <button onClick={() => setMedia((x) => x.filter((_, j) => j !== i))} aria-label="Remove photo" className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white"><X size={13} /></button>
                  </div>
                ))}
              </div>
            )
          )}
          {showYt && media.length === 0 && (
            <p className="rounded-xl bg-paper px-3 py-2 text-xs text-ink-900/65">
              {videoEnabled === false ? "Video uploads aren't switched on yet. " : ""}Paste a YouTube link in your post and the video will play right in the feed.
            </p>
          )}
          {uploading && <p className="flex items-center gap-2 text-sm text-ink-900/60"><Loader2 size={15} className="animate-spin" /> {uploading}</p>}
          {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-ink-900/10 px-4 py-3">
          <button onClick={() => photoRef.current?.click()} disabled={!!uploading} title="Add photos" className="rounded-full p-2.5 text-sky-700 hover:bg-paper disabled:opacity-40"><ImageIcon size={21} /></button>
          <button onClick={() => (videoEnabled ? videoRef.current?.click() : setShowYt(true))} disabled={!!uploading} title="Add a video" className="rounded-full p-2.5 text-emerald-700 hover:bg-paper disabled:opacity-40"><PlaySquare size={21} /></button>
          <select value={tag} onChange={(e) => setTag(e.target.value)} className="rounded-full border border-ink-900/15 bg-white px-3 py-1.5 text-xs text-ink-900/70" aria-label="Topic">
            <option value="">Add a topic</option>
            {TAGS.map((t) => <option key={t}>{t}</option>)}
          </select>
          <button onClick={submit} disabled={!canPost} className="btn-primary ml-auto disabled:opacity-40">{busy ? "Posting…" : "Post"}</button>
          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
          <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={(e) => { addVideo(e.target.files); e.target.value = ""; }} />
        </div>
      </div>
    </div>
  );
}

/** LinkedIn-style feed: composer, For you / Network tabs, posts that keep loading as you scroll. */
type Tab = "foryou" | "network" | "news";
const NEWS_EVERY = 2; // one feed, like LinkedIn: a news story after every 2 posts

export function Feed({ me, initial, initialNext, mode = "home", userId, initialNews = [], initialNewsNext = null }: {
  me: Me; initial: Post[]; initialNext: string | null; mode?: "home" | "user"; userId?: string;
  initialNews?: News[]; initialNewsNext?: number | null;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const tab = "foryou" as Tab; // single LinkedIn-style feed: posts and education news together
  const [news, setNews] = useState<News[]>(initialNews);
  const [newsNext, setNewsNext] = useState<number | null>(initialNewsNext);
  const newsLoading = useRef(false);
  const [posts, setPosts] = useState<Post[]>(initial);
  const [next, setNext] = useState<string | null>(initialNext);
  const [loading, setLoading] = useState(false);
  const [composer, setComposer] = useState<{ mode: Mode; focus?: "photo" | "video" } | null>(null);
  const [toast, setToast] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);

  const load = useCallback(async (t: string, cursor: string | null, replace: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true; setLoading(true);
    try {
      const q = new URLSearchParams({ tab: mode === "user" ? "user" : t });
      if (userId) q.set("user", userId);
      if (cursor) q.set("cursor", cursor);
      const r = await fetch(`/api/posts/feed?${q}`);
      const d = await r.json();
      if (r.ok) {
        setPosts((p) => (replace ? d.posts : [...p, ...d.posts.filter((x: Post) => !p.some((y) => y.id === x.id))]));
        setNext(d.next);
      }
    } finally { loadingRef.current = false; setLoading(false); }
  }, [mode, userId]);

  const loadNews = useCallback(async (offset: number) => {
    if (newsLoading.current) return;
    newsLoading.current = true; setLoading(true);
    try {
      const r = await fetch(`/api/news?offset=${offset}`);
      const d = await r.json();
      if (r.ok) {
        setNews((n) => (offset === 0 ? d.items : [...n, ...d.items.filter((x: News) => !n.some((y) => y.id === x.id))]));
        setNewsNext(d.next);
      }
    } finally { newsLoading.current = false; setLoading(false); }
  }, []);

  // Infinite scroll: posts first; in "For you" (and the News tab) keep going with more news once posts run out.
  const wantsPosts = tab !== "news" && next;
  const wantsNews = mode === "home" && tab !== "network" && !wantsPosts && newsNext !== null;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || (!wantsPosts && !wantsNews)) return;
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      if (wantsPosts) load(tab, next, false); else if (newsNext !== null) loadNews(newsNext);
    }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [next, tab, load, wantsPosts, wantsNews, newsNext, loadNews]);

  // ---- Refresh (LinkedIn-style): a button, plus a "New posts" pill when something new arrives ----
  const [refreshing, setRefreshing] = useState(false);
  const [fetchingNews, setFetchingNews] = useState(false);
  const [fresh, setFresh] = useState<{ posts: number; news: number } | null>(null);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [, tick] = useState(0);
  const postsRef = useRef(posts);
  const newsRef = useRef(news);
  postsRef.current = posts;
  newsRef.current = news;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const fetchTop = useCallback(async (askForLatestNews: boolean) => {
    const [pr, nr] = await Promise.all([
      fetch(`/api/posts/feed?tab=foryou`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/news?offset=0${askForLatestNews ? "&refresh=1" : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    return { pr, nr } as { pr: { posts: Post[]; next: string | null } | null; nr: { items: News[]; next: number | null; refreshing?: boolean } | null };
  }, []);

  /** Loads the newest posts and news to the top of the feed. */
  const refresh = useCallback(async (askForLatestNews = true) => {
    if (mode !== "home") return;
    setRefreshing(true);
    setFresh(null);
    try {
      const { pr, nr } = await fetchTop(askForLatestNews);
      if (pr) { setPosts(pr.posts); setNext(pr.next); }
      if (nr) { setNews(nr.items); setNewsNext(nr.next); }
      setUpdatedAt(Date.now());
      window.scrollTo({ top: 0, behavior: "smooth" });
      // A world-news search was started: it takes about a minute, so pick up its stories as they land.
      if (nr?.refreshing) {
        setFetchingNews(true);
        timers.current.forEach(clearTimeout);
        timers.current = [45_000, 90_000].map((ms, i) => setTimeout(async () => {
          const { nr: later } = await fetchTop(false);
          if (later) {
            const known = new Set(newsRef.current.map((n) => n.id));
            const added = later.items.filter((n) => !known.has(n.id));
            if (added.length) { setNews((cur) => [...added, ...cur.filter((n) => !added.some((a) => a.id === n.id))]); setUpdatedAt(Date.now()); }
          }
          if (i === 1) setFetchingNews(false);
        }, ms));
      }
    } finally {
      setRefreshing(false);
    }
  }, [mode, fetchTop]);

  // Every minute while the page is open, check quietly for new posts or news and offer them (like LinkedIn's "New posts").
  useEffect(() => {
    if (mode !== "home") return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const { pr, nr } = await fetchTop(false);
      const havePosts = new Set(postsRef.current.map((p) => p.id));
      const haveNews = new Set(newsRef.current.map((n) => n.id));
      const newPosts = (pr?.posts ?? []).filter((p) => !havePosts.has(p.id) && p.user_id !== me.id).length;
      const newNews = (nr?.items ?? []).filter((n) => !haveNews.has(n.id)).length;
      if (newPosts || newNews) setFresh({ posts: newPosts, news: newNews });
    };
    const every = setInterval(check, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    const clock = setInterval(() => tick((n) => n + 1), 30_000);
    return () => { clearInterval(every); clearInterval(clock); document.removeEventListener("visibilitychange", onVisible); timers.current.forEach(clearTimeout); };
  }, [mode, fetchTop, me.id]);

  const since = (() => {
    const m = Math.floor((Date.now() - updatedAt) / 60_000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
  })();

  useEffect(() => {
    if (mode === "home" && sp.get("compose")) {
      const c = sp.get("compose");
      setComposer({ mode: c === "article" ? "article" : "post", focus: c === "photo" ? "photo" : c === "video" ? "video" : undefined });
      router.replace("/dashboard", { scroll: false });
    }
  }, [sp, mode, router]);


  // "For you": a news story after every few posts; once posts run out, the rest of the news follows.
  const items: ({ kind: "post"; p: Post } | { kind: "news"; n: News })[] = [];
  if (tab === "news") news.forEach((n) => items.push({ kind: "news", n }));
  else {
    let k = 0;
    posts.forEach((p, i) => {
      items.push({ kind: "post", p });
      if (mode === "home" && tab === "foryou" && (i + 1) % NEWS_EVERY === 0 && k < news.length) items.push({ kind: "news", n: news[k++] });
    });
    if (mode === "home" && tab === "foryou" && !next) while (k < news.length) items.push({ kind: "news", n: news[k++] });
  }
  function posted(msg?: string) {
    setComposer(null);
    if (msg) { setToast(msg); setTimeout(() => setToast(""), 5000); }
    load(tab, null, true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-3">
      {mode === "home" && (
        <>
          <div className="card p-4">
            <div className="flex items-center gap-3">
              <FeedAvatar name={me.name} image={me.image} size={48} />
              <button onClick={() => setComposer({ mode: "post" })} className="flex-1 rounded-full border border-ink-900/20 px-5 py-3 text-left text-sm font-semibold text-ink-900/60 hover:bg-paper">Start a post</button>
            </div>
            <div className="mt-2 grid grid-cols-3">
              <button onClick={() => setComposer({ mode: "post", focus: "video" })} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-ink-900/70 hover:bg-paper"><PlaySquare size={20} className="text-emerald-700" /> Video</button>
              <button onClick={() => setComposer({ mode: "post", focus: "photo" })} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-ink-900/70 hover:bg-paper"><ImageIcon size={20} className="text-sky-700" /> Photo</button>
              <button onClick={() => setComposer({ mode: "article" })} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-ink-900/70 hover:bg-paper"><FileText size={20} className="text-orange-700" /> <span className="truncate">Write article</span></button>
            </div>
          </div>
          {toast && <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{toast}</p>}
          <div className="flex items-center gap-2 px-1 text-xs text-ink-900/45">
            <span className="h-px flex-1 bg-ink-900/10" />
            <span className="hidden sm:inline">Posts from the community and education news from around the world</span>
            <span className="sm:hidden">Posts &amp; education news</span>
            <button
              type="button"
              onClick={() => refresh(true)}
              disabled={refreshing}
              title={`Updated ${since}. Get the latest posts and news`}
              className="ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink-900/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 shadow-sm transition hover:border-gold-500 hover:text-gold-600 disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
          <div className="flex items-center justify-end gap-1.5 px-1 text-[11px] text-ink-900/40" aria-live="polite">
            {fetchingNews ? (<><Loader2 size={11} className="animate-spin" /> Fetching the latest education news from around the world…</>) : <>Updated {since}</>}
          </div>
          {fresh && (
            <div className="pointer-events-none sticky top-20 z-30 flex justify-center">
              <button
                type="button"
                onClick={() => refresh(false)}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-gold-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-gold-600/30 transition hover:bg-gold-600"
              >
                <ArrowUp size={15} />
                {fresh.posts && fresh.news ? "New posts and news" : fresh.posts ? `${fresh.posts} new post${fresh.posts === 1 ? "" : "s"}` : "New education news"}
              </button>
            </div>
          )}
        </>
      )}

      {items.map((it) => it.kind === "post"
        ? <PostCard key={`p${it.p.id}`} post={it.p} me={me} onDeleted={(id) => setPosts((x) => x.filter((y) => y.id !== id))} />
        : <NewsCard key={`n${it.n.id}`} n={it.n} />)}

      {loading && <div className="flex justify-center py-6 text-ink-900/45"><Loader2 className="animate-spin" /></div>}
      {!loading && tab === "news" && news.length === 0 && (
        <div className="card p-8 text-center">
          <p className="font-semibold">Education news is on its way.</p>
          <p className="mt-1 text-sm text-ink-900/55">Stories are gathered from around the world every few hours. Check back in a minute.</p>
        </div>
      )}
      {!loading && tab !== "news" && items.length === 0 && (
        <div className="card p-8 text-center">
          <p className="font-semibold">{mode === "user" ? "No posts yet." : tab === "network" ? "Nothing from your network yet." : "No posts yet."}</p>
          <p className="mt-1 text-sm text-ink-900/55">
            {mode === "user" ? "Posts will show up here." : tab === "network" ? "Follow principals, teachers and vendors to see their posts here." : "Be the first to share something with the community."}
          </p>
        </div>
      )}
      {!loading && items.length > 0 && !wantsPosts && !wantsNews && <p className="py-4 text-center text-xs text-ink-900/40">You&apos;re all caught up.</p>}
      <div ref={sentinel} className="h-1" />

      {composer && <ComposerModal me={me} mode={composer.mode} focus={composer.focus} onClose={() => setComposer(null)} onPosted={posted} />}
    </div>
  );
}
