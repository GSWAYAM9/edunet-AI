"use client";

import { useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

/** Landing-page intro video: plays muted on loop; controls for pause/resume, replay and sound. */
export function IntroVideo({ src, poster }: { src: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  function togglePlay() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }

  function replay() {
    const v = ref.current;
    if (!v) return;
    v.currentTime = 0;
    void v.play();
  }

  function toggleSound() {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    // First time sound is turned on, start from the beginning so the welcome is heard in full.
    if (!v.muted && v.currentTime > 1 && !v.dataset.heard) {
      v.currentTime = 0;
    }
    if (!v.muted) {
      v.dataset.heard = "1";
      void v.play();
    }
    setMuted(v.muted);
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const v = ref.current;
    if (!v || !v.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    v.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * v.duration;
  }

  const btn =
    "grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

  return (
    <div className="group relative bg-ink-950">
      <video
        ref={ref}
        src={src}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration) setProgress(v.currentTime / v.duration);
        }}
        onClick={togglePlay}
        className="block aspect-square w-full cursor-pointer object-cover"
        aria-label="Welcome to EduConnect — introduction video"
      />

      {paused && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Resume video"
          className="absolute inset-0 grid place-items-center bg-ink-950/30"
        >
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/90 text-ink-900 shadow-lg">
            <Play size={28} className="ml-1" />
          </span>
        </button>
      )}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/85 via-ink-950/40 to-transparent px-4 pb-3 pt-10">
        <div
          role="slider"
          aria-label="Video progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          tabIndex={-1}
          onClick={seek}
          className="mb-3 h-1.5 cursor-pointer overflow-hidden rounded-full bg-white/25"
        >
          <div className="h-full rounded-full bg-gold-400" style={{ width: `${progress * 100}%` }} />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={togglePlay} className={btn} aria-label={paused ? "Resume" : "Pause"} title={paused ? "Resume" : "Pause"}>
            {paused ? <Play size={16} className="ml-0.5" /> : <Pause size={16} />}
          </button>
          <button type="button" onClick={replay} className={btn} aria-label="Repeat from start" title="Repeat from start">
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            onClick={toggleSound}
            className="ml-auto flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/30"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {muted ? "Tap for sound" : "Sound on"}
          </button>
        </div>
      </div>
    </div>
  );
}
