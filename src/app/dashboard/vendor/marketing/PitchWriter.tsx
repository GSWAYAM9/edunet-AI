"use client";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, LoaderCircle, Sparkles } from "lucide-react";

export function PitchWriter({ offers }: { offers: { id: number; title: string }[] }) {
  const [offerId, setOfferId] = useState(offers[0]?.id ?? 0);
  const [goal, setGoal] = useState("Book a 20-minute demo");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true); setError(""); setText("");
    try {
      const r = await fetch("/api/ai/marketing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ offerId: offerId || undefined, goal }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong");
      setText(j.text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <select value={offerId} onChange={(e) => setOfferId(Number(e.target.value))} className="input">
          <option value={0}>My products in general</option>
          {offers.map((o) => <option key={o.id} value={o.id}>Offer: {o.title}</option>)}
        </select>
        <input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} className="input" placeholder="Goal, e.g. book a demo" />
        <button onClick={run} disabled={busy} className="btn-primary">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} Write my pitch</button>
      </div>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      {text && (
        <div className="mt-4 rounded-xl bg-paper p-4">
          <div className="prose-ai"><ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown></div>
          <button onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="btn-ghost btn-sm mt-3"><Copy size={13} /> {copied ? "Copied" : "Copy"}</button>
        </div>
      )}
    </div>
  );
}
