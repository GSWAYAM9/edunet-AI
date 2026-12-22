"use client";

import { useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import type { PlanDoc } from "./plan-doc";

export function DownloadPdf({ doc }: { doc: PlanDoc }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run() {
    setBusy(true); setErr("");
    try {
      const { renderPlanPdf } = await import("./PlanPdf");
      const blob = await renderPlanPdf(doc, window.location.origin);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const p = doc.params;
      const name = [p.subject, `${p.grade}${p.section ? `-${p.section}` : ""}`, p.kind === "lessons" ? "Lesson plans" : "Scheme of work"]
        .join(" ").replace(/[^A-Za-z0-9 _-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
      a.download = `${name || "Academic plan"}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      console.error(e);
      setErr("Couldn't create the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      {err && <span className="text-sm text-red-700">{err}</span>}
      <button type="button" onClick={run} disabled={busy} className="btn-primary">
        {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />} {busy ? "Preparing PDF…" : "Download PDF"}
      </button>
    </span>
  );
}
