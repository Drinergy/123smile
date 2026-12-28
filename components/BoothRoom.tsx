"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { FIRST_THEME, isFull, LAYOUTS, MAX_PEOPLE, type Booth } from "@/lib/booth";
import { forgetExcept, lostToReload, useCaptures } from "@/lib/captures";
import { comeBack, forgetMe, myId, openElsewhere, remember, surelyMe } from "@/lib/me";
import { readyPlayers } from "@/lib/keepsakes";
import { act, leaveBooth, stay, useBooth, useReachable } from "@/lib/room";
import { useCamera } from "@/lib/useCamera";
import { useCall, useMic } from "@/lib/call";
import { Icon, Logo, Paper, Ticks } from "./art";
import { Late, listNames, Shoot } from "./Shoot";
import { Video } from "./Video";
import { CameraProblem, Controls, TurnOn, Viewfinder, type Camera, type VideoRef } from "./Viewfinder";

/** Who an empty seat might be for. Seat one is always taken by whoever is looking. */
const SAVED_FOR = ["bestie?", "your sister?", "lola?", "the loud one?", "the late one?"];

/** Back can't be stopped, only noticed, so with unsaved photos it first goes to a second copy of this page. */
const stayHere = () => history.state?.stay || history.pushState({ ...history.state, stay: true }, "", location.href);
/** Erases every set but this one, with what people drew and wrote on it. A reload keeps those. */
function forget(round?: string) {
  forgetExcept(round);
  for (const key of Object.keys(sessionStorage)) if (key.startsWith("design:") && key !== `design:${round}`) sessionStorage.removeItem(key);
}

const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((o) => o.id === id)!.label;

export function BoothRoom({ code }: { code: string }) {
  const mic = useMic();
  const own = useCamera(mic);
  const video = useRef<HTMLVideoElement>(null);
  // Never rendered before the booth loads, so the server value is never seen.
  const [me] = useState(() => (typeof window === "undefined" ? "" : (comeBack(code), myId())));
  const [elsewhere] = useState(() => typeof window !== "undefined" && openElsewhere());
  const [name, setName] = useState(""); // Theirs once they have stepped in.
  const live = { mic: mic.state === "on", camera: !!own.stream };
  const booth = useBooth(code, name ? { name, ...live } : null);
  const reachable = useReachable();
  const asking = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const entered = useRef(false);
  useEffect(() => void (entered.current = !!name), [name]);
  useEffect(() => {
    const leave = () => entered.current && leaveBooth(code);
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      leave();
      // Not when the page only draws itself again after an error, see error.tsx.
      setTimeout(() => {
        if (location.pathname.toUpperCase().endsWith(code)) return;
        forget();
        forgetMe();
      });
    };
  }, [code]);

  useEffect(() => {
    addEventListener("click", readyPlayers, true); // Before the button itself, which may start the video.
    return () => removeEventListener("click", readyPlayers, true);
  }, []);

  const enter = async (chosen: string) => {
    entered.current = true; // They may leave before the answer.
    await stay(code, { name: chosen, ...live });
    setName(chosen);
  };

  const inside = booth?.people.find((p) => p.id === me);
  const theirs = !!inside || booth?.ownerId === me; // Not when they only look at the link.
  useEffect(() => void (theirs && remember(code)), [theirs, code]);
  const camera = { ...own, mic };
  const round = booth?.round;
  const roundId = round ? `${code}-${round.at}` : undefined;
  const sharing = round && roundId ? { id: roundId, me, cast: round.cast.map((p) => p.id), taken: round.shots.length } : null;
  useEffect(() => {
    if (booth) forget(roundId);
  }, [!booth, roundId]);
  const { videos, unreachable } = useCall(code, me, (name && booth?.people.map((p) => p.id)) || [], sharing, mic.track, own.stream?.getVideoTracks()[0] ?? null);
  // Your photos are yours to see, even if someone took your seat while you were out.
  const inPhotos = booth?.round?.cast.find((p) => p.id === me) ?? null;
  // After a reload, people in the photos go straight back in.
  useEffect(() => {
    if (inPhotos && !name) surelyMe().then(() => setName(inPhotos.name));
  }, [inPhotos, name]);

  // Nothing is kept once they go, so this is the last chance to save.
  const captures = useCaptures(roundId ?? "");
  const unsaved = !!inPhotos && !!roundId && !!round?.shots.length && !round.saved.includes(me) && !lostToReload(roundId, captures);
  const guard = useRef({ unsaved, copied: false });
  useEffect(() => {
    guard.current.unsaved = unsaved;
    if (!unsaved) return;
    stayHere();
    guard.current.copied = true;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [unsaved]);
  useEffect(() => {
    guard.current.copied ||= !!history.state?.stay; // Still there after a reload.
    const back = () => {
      if (!location.pathname.toUpperCase().endsWith(code)) return; // Already gone, though the next page is still loading.
      if (guard.current.unsaved) {
        stayHere();
        if (!asking.current!.open) asking.current!.showModal();
      } else if (guard.current.copied && !history.state?.stay) history.back(); // Saved, so one press is enough.
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [code]);
  const leaving = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // Those open another tab and leave this one alone.
    if (!unsaved) return;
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
      {!reachable && <p className="offline" role="status">Lost the booth for a moment. Reconnecting.</p>}
      <dialog ref={asking} className="ask" aria-labelledby="leave-title" aria-describedby="leave-why">
        <h2 id="leave-title">Leave without saving?</h2>
        <p id="leave-why">Your photos and video are only on this page. Once you leave, they&rsquo;re gone.</p>
        {/* The safe choice comes first, so it gets the focus. */}
        <form method="dialog" className="actions">
          <button className="button dark">Stay and save</button>
          <button className="button line" onClick={() => router.push("/")}>Leave anyway</button>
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
          {elsewhere && <Elsewhere />}
          <div className="actions"><Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link></div>
        </main>
      )}
      {booth && !inside && !inPhotos && !isFull(booth) && <Door booth={booth} isHost={booth.ownerId === me} camera={camera} video={video} onEnter={enter} elsewhere={elsewhere} />}
      {booth && inside && !booth.round && <Waiting booth={booth} me={me} camera={camera} video={video} videos={videos} unreachable={unreachable} />}
      {booth?.round && inPhotos && <Shoot key={booth.round.at} booth={booth} round={booth.round} me={me} camera={camera} video={video} videos={videos} />}
      {booth?.round && inside && !inPhotos && <Late booth={booth} round={booth.round} isHost={booth.hostId === me} />}
    </div>
  );
}

/** On phones every tap on the link can open a new tab, and the old one still has their seat and photos. */
const Elsewhere = () => <p className="error" role="status"><Icon name="alert" />This booth is already open in another tab. Go back to it to pick up where you left off.</p>;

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

type DoorProps = { booth: Booth; isHost: boolean; camera: Camera; video: VideoRef; onEnter: (name: string) => Promise<void>; elsewhere: boolean };

function Door({ booth, isHost, camera, video, onEnter, elsewhere }: DoorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<{ text: string; noName?: true; at: number }>();
  const [busy, setBusy] = useState(false);
  const others = booth.people.length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const typed = input.current!.value.trim();
    setError(undefined);
    if (typed) {
      setBusy(true);
      try {
        return await onEnter(typed);
      } catch {
        setError({ text: "We couldn’t reach the booth. Check your connection, then try again.", at: Date.now() });
      } finally {
        setBusy(false);
      }
    } else setError({ text: "Add a name so the others know it’s you.", noName: true, at: Date.now() });
    input.current!.focus();
  }

  return (
    <main className="door">
      <Viewfinder camera={camera} video={video} look={isHost ? 0 : 1} />
      <div className="door-copy">
        <h1>{isHost ? (others ? "Welcome back." : "You’re first in.") : booth.hostName ? `${booth.hostName} saved you a spot.` : "You’re invited."}</h1>
        <p>
          {isHost && !others ? "Check your hair, tell us your name, and we’ll give you a link to send." : others ? `${others} of ${MAX_PEOPLE} already inside. Check your hair, they’ll see you once you step in.` : "Nobody’s inside yet. Check your hair and come in."}
        </p>
        {elsewhere && <Elsewhere />}
        <form onSubmit={submit} noValidate>
          <label htmlFor="name">Your name</label>
          <input
            ref={input}
            id="name"
            name="name"
            maxLength={20}
            autoComplete="given-name"
            enterKeyHint="go"
            aria-invalid={!!error?.noName}
            aria-describedby={error ? "name-error" : undefined}
            onInput={() => setError(undefined)}
          />
          {error && <p key={error.at} id="name-error" className="error" role="alert"><Icon name="alert" />{error.text}</p>}
          <CameraProblem camera={camera} />
          <button type="submit" className="button red" aria-disabled={busy}>{busy ? "Opening the curtain" : camera.stream ? "Step inside" : "Step inside, camera off"} <Icon name="arrow" /></button>
        </form>
      </div>
    </main>
  );
}

type WaitingProps = { booth: Booth; me: string; camera: Camera; video: VideoRef; videos: ReadonlyMap<string, MediaStream>; unreachable: string[] };

function Waiting({ booth, me, camera, video, videos, unreachable }: WaitingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isHost = booth.hostId === me;
  const count = booth.people.length;
  const cut = booth.people.filter((p) => unreachable.includes(p.id));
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
        {cut.length > 0 && <p className="error" role="alert"><Icon name="alert" />We can&rsquo;t connect you to {listNames(cut)}. One of you may be on a strict network, so try other Wi-Fi or mobile data.</p>}
        {isHost ? (
          <div className="start">
            <button type="button" className={`button ${count > 1 ? "red" : "dark"}`} onClick={() => act(booth.code, "start")}>
              {count > 1 ? `Start with ${count}` : "Start now"} <Icon name="arrow" />
            </button>
            {count === 1 && <p>Flying solo, or all squeezed around one camera? No need to wait.</p>}
          </div>
        ) : (
          <p className="host-note">{host} starts when everyone&rsquo;s in.</p>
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
