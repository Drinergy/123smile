"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { takePhoto, useCamera } from "@/lib/useCamera";
import { Icon, Shutter, SplitFrame } from "./art";
import { Video } from "./Video";

const FRAMES = 3;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A working booth for one: three countdowns, three photos, nothing leaves the page. */
export function HeroStrip() {
  const camera = useCamera();
  const video = useRef<HTMLVideoElement>(null);
  const run = useRef(0);
  const [shots, setShots] = useState<string[]>([]);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => () => void run.current++, []);

  // The button moves to the next frame, so from the keyboard, go with it.
  const strip = useRef<HTMLDivElement>(null);
  const byKeyboard = useRef(false);
  const press = (what: () => void) => (event: MouseEvent) => {
    byKeyboard.current = event.detail === 0;
    what();
  };
  useEffect(() => {
    if (byKeyboard.current && document.activeElement === document.body) strip.current!.querySelector<HTMLElement>(".put-me-in")?.focus({ preventScroll: true });
  }, [shots.length, camera.state]);

  function stop() {
    run.current++;
    setCount(null);
    camera.stop();
  }

  async function play() {
    const mine = ++run.current;
    const over = () => mine !== run.current;
    // Each frame mounts its own video. Until it has a drawable picture, a photo would come out black.
    const picture = async () => {
      do await wait(60);
      while (!over() && (video.current?.readyState ?? 0) < HTMLMediaElement.HAVE_CURRENT_DATA);
    };
    setShots([]);
    setCount(null); // Left over if the camera was unplugged mid-count.
    if (!(await camera.start()) || over()) return;
    for (let i = 0; i < FRAMES; i++) {
      await picture();
      // On a phone the lower frames start off screen, and people need to see themselves.
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!over()) video.current?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      for (let n = 1; n <= 3 && !over(); n++) {
        setCount(n);
        await wait(800);
      }
      await picture();
      if (over() || !video.current) return;
      const shot = takePhoto(video.current, 400, 600);
      setCount(null);
      setShots((s) => [...s, shot]);
    }
    camera.stop();
  }

  const { state, stream } = camera;
  const failed = state === "blocked" || state === "missing";
  const done = shots.length === FRAMES;

  return (
    <div className="hero-strip" ref={strip}>
      <span className="tape" aria-hidden="true" />
      <div className="sheet theme-plain layout-strip">
        <div className="frames">
        {Array.from({ length: FRAMES }, (_, i) => {
          const live = stream && i === shots.length;
          return (
            <SplitFrame
              key={i}
              pose={i}
              you={shots[i] ? <img src={shots[i]} alt={`You, photo ${i + 1}`} /> : live ? <Video stream={stream} ref={video} /> : undefined}
            >
              {shots[i] && <Shutter />}
              {live && count && <span key={count} className="count" aria-hidden="true">{count}</span>}
              {i === 0 && !stream && (
                <button type="button" className="button light small put-me-in" onClick={press(play)} disabled={state === "asking"}>
                  <Icon name="camera" />
                  {state === "asking" ? "Allow camera" : done ? "Go again" : failed ? "Try again" : "Put me in"}
                </button>
              )}
              {live && <button type="button" className="button light small put-me-in" onClick={press(stop)}>Stop</button>}
            </SplitFrame>
          );
        })}
        </div>
        <p className={failed ? "strip-note problem" : "strip-note"} role="status">
        {state === "blocked" && "Your browser is blocking the camera. Allow it in the address bar, then try again."}
        {state === "missing" && "We can’t find a camera on this device."}
        {stream && (count ? `Photo ${shots.length + 1} of ${FRAMES}` : "Hold still")}
        {done && "Looking good. Now get the real friend."}
        {!failed && !stream && !done && "Your half is on the left. Photos stay on this page."}
      </p>
      </div>
    </div>
  );
}
