"use client";

import { useRef, useState } from "react";
import { Volume2, VolumeX, Play } from "lucide-react";

/** Landing-page intro video: plays muted on loop like a feed video; tap for sound. */
export function IntroVideo({ src, poster }: { src: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);

  function toggleSound() {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted) {
      v.currentTime = 0;
      void v.play();
    }
    setMuted(v.muted);
  }

  function togglePlay() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  }

  return (
    <div className="relative overflow-hidden rounded-xl bg-ink-950 ring-1 ring-ink-900/10">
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
        onClick={togglePlay}
        className="aspect-square w-full cursor-pointer object-cover"
        aria-label="Welcome to EduConnect — introduction video"
      />
      {paused && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 grid place-items-center bg-ink-950/30"
        >
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/90 text-ink-900 shadow-lg">
            <Play size={28} className="ml-1" />
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={toggleSound}
        className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-ink-950/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-ink-950/85"
      >
        {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        {muted ? "Tap for sound" : "Sound on"}
      </button>
    </div>
  );
}
