"use client";
import { useEffect } from "react";

/** Errors that mean the browser is running code from an older deployment: a fresh load fixes them. */
const STALE = /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Failed to fetch|Server Action .* was not found|deployment/i;

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    const text = `${error.name}: ${error.message}`;
    if (STALE.test(text)) {
      // Reload once (not in a loop) to pick up the latest version of the site.
      const key = `reloaded:${location.pathname}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        location.reload();
      }
    }
  }, [error]);

  const detail = error.digest ? `Code ${error.digest}` : `${error.name}: ${error.message}`.slice(0, 220);
  return (
    <main className="grid min-h-[70vh] place-items-center px-5 text-center">
      <div className="max-w-xl">
        <p className="h-display text-3xl font-semibold">Something went wrong</p>
        <p className="mt-2 text-sm text-ink-900/60">Reloading the page usually fixes this. If it keeps happening, send us the line below.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => location.reload()} className="btn-primary">Reload page</button>
          <button onClick={reset} className="btn-ghost">Try again</button>
        </div>
        <p className="mt-6 break-words rounded-xl bg-paper-2 px-4 py-2 font-mono text-xs text-ink-900/55">{detail}</p>
      </div>
    </main>
  );
}
