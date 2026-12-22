"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, LoaderCircle, Upload, X } from "lucide-react";
import { IMPORTS, IMPORT_CHUNK, MAX_IMPORT_ROWS, cellText, cleanRow, mapHeaders, type ImportKind } from "@/lib/erp-import";
import { erpImport, type ImportResult } from "./import-actions";

type Parsed = {
  file: string;
  rows: { n: number; raw: Record<string, string> }[];
  valid: number;
  errors: { row: number; reason: string }[];
  mapped: string[];
  ignored: string[];
  preview: Record<string, string>[];
};

async function readFile(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") {
    const Papa = (await import("papaparse")).default;
    const text = await file.text();
    const res = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
    return res.data.map((r) => r.map((c) => cellText(c)));
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
    const { readSheet } = await import("read-excel-file/browser");
    const data = await readSheet(file);
    return data.map((r) => r.map((c) => cellText(c)));
  }
  if (name.endsWith(".xls")) throw new Error("Old .xls files aren't supported. In Excel choose File → Save As → Excel Workbook (.xlsx) or CSV, then upload that.");
  throw new Error("Please upload an Excel (.xlsx) or CSV file.");
}

export function ImportPanel({ kind, defaultOpen = false }: { kind: ImportKind; defaultOpen?: boolean }) {
  const cfg = IMPORTS[kind];
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(defaultOpen);
  const [drag, setDrag] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setErr(""); setParsed(null); setResult(null);
    if (file.size > 10 * 1024 * 1024) { setErr("That file is larger than 10 MB. Split it into smaller files."); return; }
    try {
      const grid = await readFile(file);
      const start = grid.findIndex((r) => r.some((c) => c));
      if (start < 0) throw new Error("The file is empty.");
      const headers = grid[start];
      const { map, missing, ignored } = mapHeaders(kind, headers);
      if (missing.length) throw new Error(`Couldn't find the column${missing.length > 1 ? "s" : ""} ${missing.join(", ")}. Check the header row, or start from the template.`);
      const body = grid.slice(start + 1)
        .map((r, i) => ({ n: start + 2 + i, r }))
        .filter(({ r }) => r.some((c) => c));
      if (!body.length) throw new Error("No data rows found under the header row.");
      if (body.length > MAX_IMPORT_ROWS) throw new Error(`That's ${body.length} rows; the limit is ${MAX_IMPORT_ROWS} per file. Split it into smaller files.`);
      const rows = body.map(({ n, r }) => {
        const raw: Record<string, string> = {};
        r.forEach((c, i) => { if (map[i]) raw[map[i]] = c; });
        return { n, raw };
      });
      const errors: Parsed["errors"] = [];
      const preview: Record<string, string>[] = [];
      let valid = 0;
      for (const { n, raw } of rows) {
        const { row, error } = cleanRow(kind, raw);
        if (row) {
          valid++;
          if (preview.length < 6) preview.push(Object.fromEntries(cfg.cols.map((c) => [c.key, row[c.key] === null ? "" : String(row[c.key])])));
        } else errors.push({ row: n, reason: error! });
      }
      setParsed({ file: file.name, rows, valid, errors, mapped: cfg.cols.filter((c) => Object.values(map).includes(c.key)).map((c) => c.header), ignored, preview });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function runImport() {
    if (!parsed) return;
    setBusy(true); setProgress(0); setErr("");
    const total: ImportResult = { added: 0, updated: 0, skipped: [] };
    try {
      for (let i = 0; i < parsed.rows.length; i += IMPORT_CHUNK) {
        const chunk = parsed.rows.slice(i, i + IMPORT_CHUNK);
        // Send rows with their real line numbers: one call per contiguous chunk.
        const r = await erpImport(kind, chunk.map((x) => x.raw), chunk[0].n);
        if (r.error) throw new Error(r.error);
        total.added += r.added; total.updated += r.updated;
        // Rows were sent contiguously from the file, but blank lines were dropped, so fix up line numbers.
        total.skipped.push(...r.skipped.map((s) => ({ ...s, row: chunk[s.row - chunk[0].n]?.n ?? s.row })));
        setProgress(Math.min(100, Math.round(((i + chunk.length) / parsed.rows.length) * 100)));
      }
      setResult(total);
      setParsed(null);
      router.refresh();
    } catch (e) {
      setErr(`${e instanceof Error ? e.message : "Import failed."}${total.added + total.updated ? ` ${total.added + total.updated} rows were saved before it stopped.` : ""}`);
      if (total.added + total.updated) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function template(type: "xlsx" | "csv") {
    const headers = cfg.cols.map((c) => c.header);
    const example = cfg.cols.map((c) => c.example);
    const name = `${kind}-template`;
    if (type === "csv") {
      const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
      const blob = new Blob(["\uFEFF" + [headers, example].map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } else {
      const writeXlsxFile = (await import("write-excel-file/browser")).default;
      await writeXlsxFile(
        [headers.map((h) => ({ value: h, fontWeight: "bold" as const })), example.map((v) => ({ value: v }))],
        { columns: headers.map((h) => ({ width: Math.max(14, h.length + 4) })) },
      ).toFile(`${name}.xlsx`);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost mb-4">
        <FileSpreadsheet size={16} /> Import {cfg.title} from Excel / CSV
      </button>
    );
  }

  return (
    <div className="card mb-6 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><FileSpreadsheet size={18} className="text-gold-600" /> Import {cfg.title} from Excel or CSV</h3>
          <p className="mt-1 text-sm text-ink-900/60">{cfg.note}</p>
        </div>
        <button type="button" onClick={() => { setOpen(false); setParsed(null); setResult(null); setErr(""); }} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-paper" aria-label="Close import"><X size={16} /></button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-900/60">Columns:</span>
        {cfg.cols.map((c) => <span key={c.key} className={`chip ${c.required ? "font-semibold text-ink-900" : ""}`}>{c.header}{c.required ? " *" : ""}</span>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => template("xlsx")} className="btn-ghost btn-sm"><Download size={13} /> Excel template</button>
        <button type="button" onClick={() => template("csv")} className="btn-ghost btn-sm"><Download size={13} /> CSV template</button>
      </div>

      {!parsed && !busy && (
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${drag ? "border-gold-500 bg-gold-300/15" : "border-ink-900/15 hover:border-gold-500/60 hover:bg-paper"}`}>
          <Upload size={22} className="text-ink-900/50" />
          <span className="text-sm font-semibold">Drop your file here or click to choose</span>
          <span className="text-xs text-ink-900/50">.xlsx or .csv · first row must be the column headings · up to {MAX_IMPORT_ROWS.toLocaleString()} rows</span>
          <input ref={input} type="file" accept=".xlsx,.xlsm,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      )}

      {err && <p className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {err}</p>}

      {parsed && !busy && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold">{parsed.file}</span>
            <span className="text-emerald-700">{parsed.valid} ready to import</span>
            {parsed.errors.length > 0 && <span className="text-red-700">{parsed.errors.length} with problems (will be skipped)</span>}
          </div>
          <p className="text-xs text-ink-900/55">
            Matched columns: {parsed.mapped.join(", ")}{parsed.ignored.length ? ` · Ignored: ${parsed.ignored.join(", ")}` : ""}
          </p>
          {parsed.preview.length > 0 && (
            <div className="overflow-x-auto rounded-xl ring-1 ring-ink-900/10">
              <table className="w-full text-xs">
                <thead className="bg-paper text-left text-ink-900/55"><tr>{cfg.cols.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2 font-semibold">{c.header}</th>)}</tr></thead>
                <tbody className="divide-y divide-ink-900/5">
                  {parsed.preview.map((r, i) => <tr key={i}>{cfg.cols.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-2">{r[c.key]}</td>)}</tr>)}
                </tbody>
              </table>
              {parsed.valid > parsed.preview.length && <p className="bg-paper px-3 py-1.5 text-xs text-ink-900/50">…and {parsed.valid - parsed.preview.length} more</p>}
            </div>
          )}
          {parsed.errors.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-red-50 px-4 py-3 text-xs text-red-800">
              {parsed.errors.slice(0, 50).map((e) => <li key={e.row}>Row {e.row}: {e.reason}</li>)}
              {parsed.errors.length > 50 && <li>…and {parsed.errors.length - 50} more</li>}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!parsed.valid} onClick={runImport} className="btn-primary">
              <Upload size={15} /> Import {parsed.valid} {cfg.unit}{parsed.valid === 1 ? "" : "s"}
            </button>
            <button type="button" onClick={() => setParsed(null)} className="btn-ghost">Choose another file</button>
          </div>
        </div>
      )}

      {busy && (
        <div className="mt-4">
          <p className="flex items-center gap-2 text-sm font-medium"><LoaderCircle size={16} className="animate-spin" /> Importing… {progress}%</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-gold-500 transition-all" style={{ width: `${progress}%` }} /></div>
        </div>
      )}

      {result && (
        <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="flex items-center gap-2 font-semibold">
            <CheckCircle2 size={16} />
            {kind === "fees" ? `${result.updated} fee record${result.updated === 1 ? "" : "s"} updated`
              : `${result.added} added${result.updated ? `, ${result.updated} updated` : ""}`}
            {result.skipped.length ? ` · ${result.skipped.length} skipped` : ""}
          </p>
          {result.skipped.length > 0 && (
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-emerald-900/80">
              {result.skipped.slice(0, 50).map((s, i) => <li key={i}>Row {s.row}: {s.reason}</li>)}
              {result.skipped.length > 50 && <li>…and {result.skipped.length - 50} more</li>}
            </ul>
          )}
          <button type="button" onClick={() => setResult(null)} className="btn-ghost btn-sm mt-3">Import another file</button>
        </div>
      )}
    </div>
  );
}
