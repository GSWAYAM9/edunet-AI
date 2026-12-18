import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-5 text-center">
      <div>
        <div className="flex justify-center"><Logo /></div>
        <p className="h-display mt-10 text-6xl font-semibold">404</p>
        <p className="mt-2 text-ink-900/60">This page doesn&apos;t exist or has moved.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn-ghost">Home</Link>
          <Link href="/dashboard" className="btn-primary">Dashboard</Link>
        </div>
      </div>
    </main>
  );
}
