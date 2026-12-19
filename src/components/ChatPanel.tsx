"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { LoaderCircle, Mic, MicOff, RotateCcw, Send, Sparkles } from "lucide-react";

/** The model occasionally emits HTML; strip tags so they never show as raw text (raw HTML is not rendered, for safety). */
const cleanReply = (t: string) =>
  t.replace(/<\/?(details|summary|b|strong|i|em|u|br|div|span|p)\b[^>]*>/gi, (tag) => (/^<\/?(b|strong)\b/i.test(tag) ? "**" : /^<br/i.test(tag) ? "\n" : ""));

type Msg = { role: "user" | "model"; content: string; tools?: string[] };

type SpeechRec = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start: () => void; stop: () => void;
};

const TOOL_LABELS: Record<string, string> = {
  search_people: "Members", search_jobs: "Job Portal", search_vendors: "Vendor Marketplace",
  search_partnerships: "Partnerships", search_exams: "Exams", search_tours: "Tours", search_trainings: "Training",
  search_universities: "Abroad Studies", search_events: "Events", get_my_school_stats: "School ERP",
};

export function ChatPanel({ channel, suggestions, initialQuery, placeholder, context, emptyTitle }: {
  channel: "assistant" | "teacher";
  suggestions: string[];
  initialQuery?: string;
  placeholder: string;
  context?: { curriculum?: string; grade?: string; subject?: string };
  emptyTitle: string;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sentInitial = useRef(false);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    setVoiceOk(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, loading]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;
    setError(null);
    const next: Msg[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          teacher: context,
          messages: next.slice(-20).map(({ role, content }) => ({ role, content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      setMessages((m) => [...m, { role: "model", content: data.reply, tools: data.toolsUsed }]);
    } catch (e) {
      setError((e as Error).message);
      setMessages((m) => m.slice(0, -1));
      setInput(content);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialQuery && !sentInitial.current) {
      sentInitial.current = true;
      send(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  function toggleVoice() {
    if (listening) { recRef.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => setInput(Array.from(e.results).map((r) => r[0].transcript).join(""));
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <div className="card flex h-[calc(100vh-15rem)] min-h-[32rem] flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        {messages.length === 0 && !loading ? (
          <div className="mx-auto max-w-2xl py-6 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-ink-900 text-gold-400"><Sparkles size={24} /></span>
            <h2 className="h-display mt-4 text-2xl font-semibold">{emptyTitle}</h2>
            <p className="mt-1 text-sm text-ink-900/55">Type or {voiceOk ? "tap the mic to speak" : "paste"} your requirement. Try one of these:</p>
            <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-xl bg-paper px-4 py-3 text-sm text-ink-900/80 transition hover:bg-paper-2">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-ink-900 px-4 py-2.5 text-sm text-white">{m.content}</div>
              ) : (
                <div key={i} className="flex gap-3">
                  <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold-500 text-ink-950"><Sparkles size={15} /></span>
                  <div className="min-w-0 flex-1">
                    {m.tools && m.tools.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {m.tools.map((t) => <span key={t} className="chip">🔎 {TOOL_LABELS[t] ?? t}</span>)}
                      </div>
                    )}
                    <div className="prose-ai overflow-x-auto"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-ink-700 underline">{children}</a> }}>{cleanReply(m.content)}</ReactMarkdown></div>
                  </div>
                </div>
              ),
            )}
            {loading && (
              <div className="flex items-center gap-3 text-sm text-ink-900/55">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gold-500 text-ink-950"><LoaderCircle size={15} className="animate-spin" /></span>
                {channel === "assistant" ? "Searching the network…" : "Thinking…"}
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {error && <p className="mx-4 mb-2 rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t border-ink-900/5 bg-white p-3">
        {messages.length > 0 && (
          <button type="button" onClick={() => { setMessages([]); setError(null); }} title="New chat"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-900/50 hover:bg-paper"><RotateCcw size={17} /></button>
        )}
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} placeholder={placeholder}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl bg-paper px-4 py-3 text-sm outline-none placeholder:text-ink-900/40 focus:ring-2 focus:ring-ink-700/15" />
        {voiceOk && (
          <button type="button" onClick={toggleVoice} title={listening ? "Stop" : "Speak"}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition ${listening ? "animate-pulse bg-rose-500 text-white" : "bg-paper text-ink-900/70 hover:bg-paper-2"}`}>
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button disabled={loading || !input.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gold-500 text-ink-950 transition hover:bg-gold-400 disabled:opacity-50">
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}
