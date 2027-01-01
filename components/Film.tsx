"use client";

import { useEffect, useRef, useState } from "react";

/** A print that moves, until pressed. `poster` is what shows before it loads, and instead of it for people who asked for less motion. */
export function Film({ src, poster, ratio, what }: { src: string; poster?: string; ratio: number; what: string }) {
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState<boolean>();
  useEffect(() => setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  useEffect(() => {
    // A phone saving battery may only play it after a tap.
    if (playing) player.current!.play().catch((error) => error.name === "NotAllowedError" && setPlaying(false));
    else player.current!.pause();
  }, [playing, src]);

  return (
    <button type="button" className={playing === false ? "film paused" : "film"} aria-label={`${playing === false ? "Play" : "Pause"} ${what}`} onClick={() => setPlaying(!playing)}>
      <video ref={player} src={src} poster={poster} preload={poster && "none"} style={{ aspectRatio: ratio }} muted loop playsInline />
    </button>
  );
}
