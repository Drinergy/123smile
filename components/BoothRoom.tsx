"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { FIRST_THEME, isFull, LAYOUTS, MAX_PEOPLE, withLive, withoutPerson, withPerson, withReturning, withRound, type Booth } from "@/lib/booth";
import { forgetExcept } from "@/lib/captures";
import { myId } from "@/lib/me";
import { now, purge, updateBooth, useBooth } from "@/lib/room";
import { wireTo } from "@/lib/wire";
import { useCamera } from "@/lib/useCamera";
import { useCall, useMic } from "@/lib/call";
import { Icon, Logo, Paper, Ticks } from "./art";
import { Late, Shoot } from "./Shoot";
import { Video } from "./Video";
import { CameraProblem, Controls, TurnOn, Viewfinder, type Camera, type VideoRef } from "./Viewfinder";

/** Who an empty seat might be for. Seat one is always taken by whoever is looking. */
const SAVED_FOR = ["bestie?", "your sister?", "lola?", "the loud one?", "the late one?"];

/** What people drew and wrote on their photos goes with the photos. A reload keeps it. */
const forgetDesigns = () => Object.keys(sessionStorage).forEach((key) => key.startsWith("design:") && sessionStorage.removeItem(key));

const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((o) => o.id === id)!.label;

export function BoothRoom({ code }: { code: string }) {
  const booth = useBooth(code);
  const mic = useMic();
  const own = useCamera(mic);
  const video = useRef<HTMLVideoElement>(null);
  // Never rendered before the booth loads, so the server value is never seen.
  const [me] = useState(() => (typeof window === "undefined" ? "" : myId()));
  const [name, setName] = useState("");
  const as = useRef("");
  const asking = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(purge, []);

  useEffect(() => {
    const leave = () => updateBooth(code, (b) => withoutPerson(b, me));
    // Also after losing the connection, when the others may have freed this seat.
    const comeBack = () => updateBooth(code, (b) => (as.current && !b.people.some((p) => p.id === me) ? withPerson(b, { id: me, name: as.current }) : withReturning(b, me)));
    const wire = wireTo(code);
    const off = wire.ready(comeBack);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", comeBack);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", comeBack);
      off();
      wire.release();
      leave();
      forgetExcept();
    };
  }, [code, me]);

  const enter = (chosen: string) => {
    setName((as.current = chosen));
    updateBooth(code, (b) => withPerson(b, { id: me, name: chosen }));
  };

  const inside = booth?.people.find((p) => p.id === me);
  const camera = { ...own, mic };
  const round = booth?.round;
  const roundId = round && `${code}-${round.at}`;
  const sharing = round && roundId ? { id: roundId, cast: round.cast.map((p) => p.id) } : null;
  useEffect(() => forgetExcept(roundId), [roundId]);
  const videos = useCall(code, me, booth?.people.map((p) => p.id) ?? [], sharing, mic.track, own.stream?.getVideoTracks()[0] ?? null);
  const live = { mic: mic.state === "on", camera: !!own.stream };
  useEffect(() => {
    if (inside && (!!inside.mic !== live.mic || !!inside.camera !== live.camera)) updateBooth(code, (b) => withLive(b, me, live));
  }, [inside, live.mic, live.camera, code, me]);

  // Your photos are yours to see, even if someone took your seat while you were out.
  const inPhotos = booth?.round?.cast.some((p) => p.id === me);

  // Nothing is kept once they go, so this is the last chance to save.
  const unsaved = !!inPhotos && !!round?.shots.length && !round.saved?.includes(me);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [unsaved]);
  const leaving = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // Those open another tab and leave this one alone.
    if (!unsaved) return forgetDesigns();
    event.preventDefault();
    asking.current!.showModal();
  };

  return (
    <div className="page">
      <header className="bar">
        <Link href="/" aria-label="1 2 3 SMILE! home" onClick={leaving}><Logo /></Link>
        {booth && (
          <div className="bar-side">
            <RoomCode code={code} />
            {inside && booth.round && <Controls camera={camera} />}
            {(inside || inPhotos) && <Link href="/" className="button line small" onClick={leaving}>Leave</Link>}
          </div>
        )}
      </header>
      <dialog ref={asking} className="ask" aria-labelledby="leave-title" aria-describedby="leave-why">
        <h2 id="leave-title">Leave without saving?</h2>
        <p id="leave-why">Your photos and video are only on this page. Once you leave, they&rsquo;re gone.</p>
        {/* The safe choice comes first, so it gets the focus. */}
        <form method="dialog" className="actions">
          <button className="button dark">Stay and save</button>
          <button className="button line" onClick={() => (forgetDesigns(), router.push("/"))}>Leave anyway</button>
        </form>
      </dialog>
      {booth === undefined && <main className="notice"><p role="status">Finding your booth</p></main>}
      {booth === null && (
        <main className="notice lost">
          <div className="join-art" aria-hidden="true"><div className="split"><div className="half vacant" /><div className="half vacant"><span>hello?</span></div></div></div>
          <h1>This booth isn&rsquo;t here.</h1>
          <p>The code <strong>{code}</strong> doesn&rsquo;t match an open booth. Ask for a fresh link, or open one yourself.</p>
          <div className="actions">
            <Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link>
            <Link href="/join" className="text-link">Try another code</Link>
          </div>
        </main>
      )}
      {booth && !inside && !inPhotos && isFull(booth) && (
        <main className="notice">
          <h1>It&rsquo;s a squeeze in there.</h1>
          <p>This booth already has {MAX_PEOPLE} people, and that&rsquo;s the limit. If someone steps out, you can come in from this page.</p>
          <div className="actions"><Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link></div>
        </main>
      )}
      {booth && !inside && !inPhotos && !isFull(booth) && <Door booth={booth} isHost={booth.hostId === me} name={name} camera={camera} video={video} onEnter={enter} />}
      {booth && inside && !booth.round && <Waiting booth={booth} me={me} camera={camera} video={video} videos={videos} />}
      {booth?.round && inPhotos && <Shoot key={booth.round.at} booth={booth} round={booth.round} me={me} camera={camera} video={video} videos={videos} />}
      {booth?.round && inside && !inPhotos && <Late booth={booth} round={booth.round} />}
    </div>
  );
}

function RoomCode({ code }: { code: string }) {
  const shown = useRef<HTMLElement>(null);
  const [result, setResult] = useState<"" | "copied" | "failed">("");

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(setResult, 2000, "");
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setResult("copied");
    } catch {
      getSelection()?.selectAllChildren(shown.current!);
      setResult("failed");
    }
  }

  return (
    <div className="room-code">
      <span>Booth</span> <strong ref={shown}>{code}</strong>
      <button type="button" className="copy-code" aria-label="Copy booth code" title="Copy booth code" onClick={copy}>
        <Icon name={result === "copied" ? "check" : "copy"} />
      </button>
      <span className="sr-only" role="status">{result === "copied" ? "Booth code copied" : result === "failed" ? "Couldn’t copy. The code is selected, so copy it by hand." : ""}</span>
    </div>
  );
}

type DoorProps = { booth: Booth; isHost: boolean; name: string; camera: Camera; video: VideoRef; onEnter: (name: string) => void };

function Door({ booth, isHost, name, camera, video, onEnter }: DoorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(0); // How many tries in a row had no name.
  const others = booth.people.length;

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = input.current!.value.trim();
    if (typed) return onEnter(typed);
    setError(error + 1);
    input.current!.focus();
  }

  return (
    <main className="door">
      <Viewfinder camera={camera} video={video} look={isHost ? 0 : 1} />
      <div className="door-copy">
        <h1>{isHost ? "You’re first in." : booth.hostName ? `${booth.hostName} saved you a spot.` : "You’re invited."}</h1>
        <p>
          {isHost ? "Check your hair, tell us your name, and we’ll give you a link to send." : others ? `${others} of ${MAX_PEOPLE} already inside. Check your hair, they’ll see you once you step in.` : "Nobody’s inside yet. Check your hair and come in."}
        </p>
        <form onSubmit={submit} noValidate>
          <label htmlFor="name">Your name</label>
          <input
            ref={input}
            id="name"
            name="name"
            defaultValue={name}
            maxLength={20}
            autoComplete="given-name"
            enterKeyHint="go"
            aria-invalid={!!error}
            aria-describedby={error ? "name-error" : undefined}
            onInput={() => setError(0)}
          />
          {error > 0 && <p key={error} id="name-error" className="error" role="alert"><Icon name="alert" />Add a name so the others know it&rsquo;s you.</p>}
          <CameraProblem camera={camera} />
          <button type="submit" className="button red">{camera.stream ? "Step inside" : "Step inside, camera off"} <Icon name="arrow" /></button>
        </form>
      </div>
    </main>
  );
}

type WaitingProps = { booth: Booth; me: string; camera: Camera; video: VideoRef; videos: ReadonlyMap<string, MediaStream> };

function Waiting({ booth, me, camera, video, videos }: WaitingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isHost = booth.hostId === me;
  const count = booth.people.length;
  const hostInside = booth.people.some((p) => p.id === booth.hostId);
  const host = booth.hostName ?? "The host";

  // The form that had focus is gone, so move focus to the new screen’s heading.
  useEffect(() => heading.current?.focus(), []);
  const { resume } = camera;
  useEffect(resume, [resume]);

  return (
    <main className={count === 1 ? "waiting alone" : "waiting"}>
      <div className="waiting-head">
        <h1 ref={heading} tabIndex={-1}>
          {count === 1 ? "Just you so far." : count === MAX_PEOPLE ? "That’s everyone!" : `${count} of you so far.`}
          <Ticks />
        </h1>
        <p>{booth.cleared && !isHost ? `${host} cleared the last set. Fix your hair, the next one’s coming.` : count < MAX_PEOPLE ? "Grab a snack, fix your hair, or just wait." : isHost ? "Nobody left to wait for. Hit start when you’re ready." : `Last chance to fix your hair before ${host} hits start.`}</p>
      </div>

      <ul className={`people theme-${FIRST_THEME}`} aria-label="People in the booth">
        {Array.from({ length: MAX_PEOPLE }, (_, i) => {
          const p = booth.people[i];
          if (!p) return <li key={`empty-${i}`} className="seat empty" aria-hidden="true"><div className="seat-photo vacant"><span>{SAVED_FOR[i - 1]}</span></div></li>;
          const mine = p.id === me;
          return (
            <li key={p.id} className="seat">
              <div className="seat-photo">
                {mine && camera.stream ? <Video stream={camera.stream} ref={video} /> : !mine && p.camera && videos.has(p.id) ? <Video stream={videos.get(p.id)!} label={`${p.name}, live`} /> : <Paper look={i} />}
                {mine && !camera.stream && <TurnOn camera={camera} small />}
                {mine && <Controls camera={camera} />}
              </div>
              <p>{p.name}{mine && " (you)"}{!mine && p.id === booth.hostId && " (host)"}{!mine && !p.mic && <span className="unheard" title="Microphone off"><Icon name="micOff" /><span className="sr-only">, microphone off</span></span>}</p>
            </li>
          );
        })}
      </ul>

      <aside className="waiting-side">
        <p className="sr-only" role="status">{count} of {MAX_PEOPLE} people in the booth</p>
        {count < MAX_PEOPLE && <Invite code={booth.code} alone={count === 1} isHost={isHost} />}
        <CameraProblem camera={camera} />
        {isHost ? (
          <div className="start">
            <button type="button" className={`button ${count > 1 ? "red" : "dark"}`} onClick={() => updateBooth(booth.code, (b) => withRound(b, now()))}>
              {count > 1 ? `Start with ${count}` : "Start now"} <Icon name="arrow" />
            </button>
            {count === 1 && <p>Flying solo, or all squeezed around one camera? No need to wait.</p>}
          </div>
        ) : (
          <p className="host-note">{hostInside ? `${host} starts when everyone’s in.` : `${host} stepped out. Hang on, or give them a nudge.`}</p>
        )}
        <p className="scene">{labelOf(LAYOUTS, booth.layout)}. After the photos, you&rsquo;ll {count > 1 && "each "}decorate your own photos and save them with the video.</p>
      </aside>
    </main>
  );
}

function Invite({ code, alone, isHost }: { code: string; alone: boolean; isHost: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<"" | "copied" | "failed">("");
  const link = `${location.origin}/b/${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setResult("copied");
    } catch {
      field.current?.select();
      setResult("failed");
    }
  }

  return (
    <div className="invite">
      <h2>{isHost ? "Send them this" : "Someone missing?"}</h2>
      <input ref={field} readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
      <button type="button" className={`button ${alone ? "red" : "dark"}`} onClick={copy}>
        <Icon name={result === "copied" ? "check" : "copy"} /> {result === "copied" ? "Link copied" : "Copy invite link"}
      </button>
      <p role="status" className="hint">
        {result === "failed" ? "Couldn’t copy. The link is selected, so copy it by hand." : <>Or read out the code: <strong>{code}</strong></>}
      </p>
    </div>
  );
}
