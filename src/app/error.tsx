"use client";
import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="grid min-h-[70vh] place-items-center px-5 text-center">
      <div>
        <p className="h-display text-3xl font-semibold">Something went wrong</p>
        <p className="mt-2 text-sm text-ink-900/60">Please try again. If it keeps happening, contact support{error.digest ? ` with code ${error.digest}` : ""}.</p>
        <button onClick={reset} className="btn-primary mt-6">Try again</button>
      </div>
    </main>
  );
}
