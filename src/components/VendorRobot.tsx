"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Loader2, RotateCcw, Send, X } from "lucide-react";

type Action = { id: string; tool: string; title: string; lines: [string, string][]; state?: "pending" | "working" | "done" | "failed" | "cancelled"; result?: string; link?: string };
type Msg = { role: "user" | "model"; content: string; actions?: Action[] };

const KEY = "educonnect.vendorAssistant.v1";
const SUGGESTIONS = [
  "Which school requirements match my business?",
  "How are my quotations doing?",
  "Help me create an offer for schools",
  "Add a new product to the marketplace",
  "Which schools should I reach out to?",
  "How do I write a winning quotation?",
];

/** A friendly robot face, drawn in the EduConnect blues. */
export function RobotFace({ size = 56, talking = false }: { size?: number; talking?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="rb-head" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dbeafe" /></linearGradient>
        <linearGradient id="rb-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#06305e" /><stop offset="1" stopColor="#0b4f9a" /></linearGradient>
      </defs>
      <line x1="32" y1="6" x2="32" y2="14" stroke="#0b8fd8" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="6" r="4" fill="#38bdf8" className={talking ? "animate-pulse" : ""} />
      <rect x="4" y="27" width="6" height="14" rx="3" fill="#0b8fd8" />
      <rect x="54" y="27" width="6" height="14" rx="3" fill="#0b8fd8" />
      <rect x="9" y="14" width="46" height="40" rx="14" fill="url(#rb-head)" stroke="#bfdbfe" strokeWidth="1.5" />
      <rect x="15" y="21" width="34" height="24" rx="9" fill="url(#rb-face)" />
      <g className="origin-center animate-[blink_4s_infinite]">
        <ellipse cx="25" cy="31" rx="3.6" ry="4.2" fill="#7dd3fc" />
        <ellipse cx="39" cy="31" rx="3.6" ry="4.2" fill="#7dd3fc" />
      </g>
      <path d={talking ? "M26 38.5 Q32 43 38 38.5 Q32 41 26 38.5Z" : "M26.5 38.5 Q32 42 37.5 38.5"} stroke="#7dd3fc" strokeWidth="2.2" fill={talking ? "#7dd3fc" : "none"} strokeLinecap="round" />
    </svg>
  );
}

export function VendorRobot({ firstName }: { firstName: string }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [hint, setHint] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { const saved = sessionStorage.getItem(KEY); if (saved) setMsgs(JSON.parse(saved)); } catch {}
    const t = setTimeout(() => setHint(true), 1500);
    const t2 = setTimeout(() => setHint(false), 9000);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch {} }, [msgs]);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy, open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setErr(""); setInput("");
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next); setBusy(true);
    try {
      const history = next.slice(-20).map((m) => ({ role: m.role, content: m.content + (m.actions?.length ? `\n[Actions: ${m.actions.map((a) => `${a.title} — ${a.state ?? "pending"}${a.result ? `: ${a.result}` : ""}`).join("; ")}]` : "") }));
      const r = await fetch("/api/vendor-assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: history }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The assistant couldn't answer.");
      setMsgs((m) => [...m, { role: "model", content: d.reply, actions: (d.actions ?? []).map((a: Action) => ({ ...a, state: "pending" })) }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(false); }
  }

  async function decide(msgIdx: number, act: Action, cancel: boolean) {
    const patch = (p: Partial<Action>) => setMsgs((m) => m.map((x, i) => (i !== msgIdx ? x : { ...x, actions: x.actions?.map((a) => (a.id === act.id ? { ...a, ...p } : a)) })));
    patch({ state: "working" });
    const r = await fetch("/api/vendor-assistant/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: act.id, cancel }) });
    const d = await r.json().catch(() => ({}));
    if (cancel) patch({ state: "cancelled", result: "Cancelled — nothing was sent." });
    else if (r.ok && d.ok) patch({ state: "done", result: d.message, link: d.link });
    else patch({ state: "failed", result: d.message || d.error || "It didn't work. Nothing was sent." });
  }

  return (
    <>
      {/* Floating robot */}
      {!open && (
        <div className="fixed bottom-20 right-4 z-50 flex items-end gap-2 md:bottom-6 md:right-6">
          {hint && (
            <button onClick={() => setOpen(true)} className="mb-3 hidden rounded-2xl rounded-br-sm bg-white px-3.5 py-2 text-left text-sm shadow-lg ring-1 ring-ink-900/10 sm:block">
              <b>Hi {firstName}!</b> I can find school requirements,<br />send quotations and create offers for you.
            </button>
          )}
          <button onClick={() => { setOpen(true); setHint(false); }} aria-label="Open the AI Assistant"
            className="group relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-white to-blue-50 shadow-[0_8px_30px_rgba(11,143,216,0.35)] ring-2 ring-gold-400/60 transition hover:-translate-y-0.5 hover:shadow-[0_10px_36px_rgba(11,143,216,0.5)]">
            <span className="absolute inset-0 animate-ping rounded-full bg-gold-400/20 [animation-duration:2.5s]" />
            <span className="relative animate-[bob_3s_ease-in-out_infinite]"><RobotFace size={50} /></span>
            <span className="absolute -right-0.5 -top-0.5 rounded-full bg-gold-500 px-1.5 py-0.5 text-[0.6rem] font-bold text-white ring-2 ring-white">AI</span>
          </button>
        </div>
      )}

      {/* Chat panel */}
      {open && (
        <div className="fixed inset-0 z-[65] flex justify-end bg-ink-950/30 sm:bg-transparent" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <section className="flex h-full w-full flex-col bg-white shadow-2xl sm:m-4 sm:h-[calc(100%-2rem)] sm:max-w-md sm:rounded-3xl sm:ring-1 sm:ring-ink-900/10">
            <header className="flex items-center gap-3 rounded-t-3xl bg-gradient-to-r from-ink-900 to-ink-700 px-4 py-3 text-white">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/95"><RobotFace size={38} talking={busy} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-tight">AI Assistant</p>
                <p className="text-xs text-white/70">{busy ? "Working on it…" : "Answers questions and does the work for you"}</p>
              </div>
              {msgs.length > 0 && <button onClick={() => { setMsgs([]); setErr(""); }} title="New conversation" className="rounded-full p-2 text-white/80 hover:bg-white/10"><RotateCcw size={17} /></button>}
              <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-2 text-white/80 hover:bg-white/10"><X size={19} /></button>
            </header>

            <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto bg-paper px-4 py-4">
              {msgs.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-2xl rounded-tl-sm bg-white p-4 text-sm shadow-sm ring-1 ring-ink-900/5">
                    <p className="font-semibold">Hi {firstName}! I&apos;m your EduConnect assistant. 👋</p>
                    <p className="mt-1 text-ink-900/70">Ask me anything about selling to schools here. I can also <b>find requirements, send quotations, create offers, add products and promote offers</b> — you just confirm.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full bg-white px-3 py-1.5 text-left text-xs font-medium text-ink-800 ring-1 ring-ink-900/10 hover:ring-gold-500">{s}</button>)}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => m.role === "user" ? (
                <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-ink-900 px-3.5 py-2 text-sm text-white">{m.content}</div>
              ) : (
                <div key={i} className="flex gap-2">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white ring-1 ring-ink-900/10"><RobotFace size={26} /></span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="prose-ai rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm shadow-sm ring-1 ring-ink-900/5">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} className="font-semibold text-gold-600 underline">{children}</a> }}>{m.content}</ReactMarkdown>
                    </div>
                    {m.actions?.map((a) => (
                      <div key={a.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gold-400/50">
                        <p className="bg-gold-300/25 px-3.5 py-2 text-sm font-semibold text-ink-900">⚡ {a.title}</p>
                        <dl className="space-y-1 px-3.5 py-2.5 text-xs">
                          {a.lines.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-24 shrink-0 text-ink-900/50">{k}</dt><dd className="min-w-0 flex-1 whitespace-pre-wrap break-words text-ink-900/85">{v}</dd></div>)}
                        </dl>
                        <div className="border-t border-ink-900/5 px-3.5 py-2.5">
                          {a.state === "pending" && (
                            <div className="flex gap-2">
                              <button onClick={() => decide(i, a, false)} className="btn-gold btn-sm"><Check size={14} /> Confirm</button>
                              <button onClick={() => decide(i, a, true)} className="btn-ghost btn-sm">Cancel</button>
                            </div>
                          )}
                          {a.state === "working" && <p className="flex items-center gap-2 text-xs text-ink-900/60"><Loader2 size={14} className="animate-spin" /> Working…</p>}
                          {(a.state === "done" || a.state === "failed" || a.state === "cancelled") && (
                            <p className={`text-xs font-medium ${a.state === "done" ? "text-emerald-700" : a.state === "failed" ? "text-rose-700" : "text-ink-900/55"}`}>
                              {a.state === "done" ? "✓ " : ""}{a.result}{a.link && a.state === "done" && <> · <Link href={a.link} onClick={() => setOpen(false)} className="underline">View</Link></>}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {busy && <div className="flex items-center gap-2 pl-10 text-xs text-ink-900/55"><Loader2 size={14} className="animate-spin" /> Thinking…</div>}
              {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t border-ink-900/10 bg-white p-3 sm:rounded-b-3xl">
              <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={2000}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                placeholder="Ask anything, or tell me what to do…" className="input max-h-32 min-h-[42px] flex-1 resize-none py-2.5" />
              <button disabled={busy || !input.trim()} aria-label="Send" className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-gold-500 text-white hover:bg-gold-600 disabled:opacity-40"><Send size={17} /></button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
