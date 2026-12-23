"use client";

import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { SubmitButton } from "@/components/SubmitButton";
import { saveAbout } from "@/app/dashboard/profile/actions";

export function AboutEditor({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [tone, setTone] = useState("professional");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function write() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/profile/about", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tone, draft: text }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong.");
      setText(j.text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={saveAbout} className="space-y-3">
      <textarea name="bio" value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} rows={6} className="input min-h-36"
        placeholder="Tell other school leaders who you are, what you lead and what you'd like to connect about — or let the AI write it from your profile." />
      <div className="flex flex-wrap items-center gap-2">
        <select value={tone} onChange={(e) => setTone(e.target.value)} className="input w-auto py-2 text-sm" aria-label="Tone">
          <option value="professional">Professional</option><option value="warm">Warm</option><option value="concise">Concise</option>
        </select>
        <button type="button" onClick={write} disabled={busy} className="btn-ghost">
          {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />} {text ? "Rewrite with AI" : "Write with AI"}
        </button>
        <SubmitButton pendingText="Saving…">Save description</SubmitButton>
        <span className="text-xs text-ink-900/45">{text.length}/1500</span>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <p className="text-xs text-ink-900/45">The AI uses your profile, experience and education below. Add those first for the best result, then review before saving.</p>
    </form>
  );
}
