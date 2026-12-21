"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";

/** Shows ?error= / ?ok= messages set by server actions, then lets the member dismiss them. */
export function Flash() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const error = sp.get("error");
  const okMsg = sp.get("ok");
  if (!error && !okMsg) return null;
  const close = () => {
    const next = new URLSearchParams(sp);
    next.delete("error");
    next.delete("ok");
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  return (
    <div className={`mb-6 flex items-start gap-3 rounded-2xl px-5 py-3 text-sm ${error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
      {error ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
      <p className="flex-1">{(error ?? okMsg)?.slice(0, 300)}</p>
      <button onClick={close} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><X size={16} /></button>
    </div>
  );
}
