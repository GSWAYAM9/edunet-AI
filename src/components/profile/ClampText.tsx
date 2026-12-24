"use client";
import { useEffect, useRef, useState } from "react";

/** Shows text clamped to a few lines with a "…see more" toggle, like LinkedIn. */
export function ClampText({ text, lines = 6, className = "" }: { text: string; lines?: number; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el) setOverflows(el.scrollHeight > el.clientHeight + 2);
  }, [text]);
  return (
    <div className={className}>
      <p ref={ref} className="whitespace-pre-line" style={open ? undefined : { display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        {open ? text : text.replace(/\s*\n+\s*/g, " ")}
      </p>
      {(overflows || open) && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1 text-xs font-semibold text-ink-900/60 hover:text-ink-900 hover:underline">
          {open ? "Show less" : "…see more"}
        </button>
      )}
    </div>
  );
}
