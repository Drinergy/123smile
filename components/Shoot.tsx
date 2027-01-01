"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { FIRST_THEME, framesOf, paperOf, phaseAt, roundSeconds, slotSize, THEMES, type Booth, type Phase, type Round } from "@/lib/booth";
import { captureKey, capturesOf, clipKey, saveCapture, spareKey, useCaptures, type Captures, lostToReload, rememberTaken } from "@/lib/captures";
import { openDarkroom } from "@/lib/darkroom";
import { BARE, LOOKS, type Design } from "@/lib/design";
import { AT_ONCE, filmSheet, joinClips, printSheet, recordingType, saveFiles, type Reel } from "@/lib/keepsakes";
import { act, now } from "@/lib/room";
import { takePhoto } from "@/lib/useCamera";
import { GroupFrame, Icon, Scraps, Sheet, Shutter, Ticks } from "./art";
import { DecoratedSheet, Editor, type Low } from "./Editor";
import { Video } from "./Video";
import { CameraProblem, MicButton, TurnOn, type Camera, type VideoRef } from "./Viewfinder";

const POSE_IDEAS = ["Your best smile.", "Now a silly one.", "Lean in, like you’re squished together.", "Everyone look shocked.", "Point at whoever’s late the most.", "Look away, like nobody’s there.", "Act like you all just won.", "Last one. Go big."];
/** For one camera, with one person or a whole group in front of it. */
const ONE_CAMERA_IDEAS = ["Your best smile.", "Now a silly one.", "Closer. Fill the frame.", "Look shocked.", "Point at the camera.", "Look away, like nobody’s there.", "Act like you just won.", "Last one. Go big."];

/** The step the whole booth is on. Counts come from the clock, so every screen counts together. */
function usePhase(round: Round, frames: number) {
  const [phase, setPhase] = useState<Phase>(() => phaseAt(round, now(), frames));
  useEffect(() => {
    const tick = () => {
      const next = phaseAt(round, now(), frames);
      setPhase((old) => (old.frame === next.frame && old.beat === next.beat ? old : next));
      if (next.beat === "done") clearInterval(timer);
    };
    const timer = setInterval(tick, 50);
    return () => clearInterval(timer);
  }, [round, frames]);
  return phase;
}

/**
 * Films a camera until stopped. Undefined when this browser can't.
 * shortcut: turning a phone mid-count freezes the rest of that one clip, use avc3 once iPhones play it (webm can, but takes four times the work)
 */
function record(stream: MediaStream, keep: (clip: Blob) => void, type = recordingType) {
  if (typeof MediaRecorder === "undefined") return;
  const recorder = new MediaRecorder(stream, { mimeType: type() });
  recorder.ondataavailable = (event) => event.data.size && keep(event.data);
  recorder.start();
  return () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
}

/** Films someone for as long as it is on the page, so one person's connection never cuts another's clip short. */
function Filming({ stream, round, clip }: { stream: MediaStream; round: string; clip: string }) {
  useEffect(
    () =>
      record(stream, (data) => {
        const had = capturesOf(round).get(clip);
        if (!(had instanceof Blob) || had.size < data.size) saveCapture(round, clip, data); // A dropped connection leaves two pieces.
      }, spareType),
    [stream, round, clip],
  );
  return null;
}

/** Live video changes size with the connection, which breaks an mp4 halfway. */
const spareType = () => (MediaRecorder.isTypeSupported("video/webm") ? "video/webm" : recordingType());

type Props = { booth: Booth; round: Round; me: string; camera: Camera; video: VideoRef; videos: ReadonlyMap<string, MediaStream> };

export function Shoot({ booth, round, me, camera, video, videos }: Props) {
  const { stream } = camera;
  const { cast } = round;
  const frames = framesOf(booth.layout);
  const { frame, beat } = usePhase(round, frames);
  const id = `${booth.code}-${round.at}`;
  const captures = useCaptures(id);
  const others = useRef(new Map<string, HTMLVideoElement>());
  const heading = useRef<HTMLHeadingElement>(null);
  const starter = useRef<HTMLButtonElement>(null);
  const done = beat === "done";
  const rolling = !done && beat !== "ready";

  // Each screen replaces the one that had focus. On phones the strip comes before the heading, so stay at the top.
  useEffect(() => {
    (starter.current ?? heading.current)?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }, [done]);

  // Everyone else whose live video is on this screen.
  const seen = cast.filter((p) => p.id !== me && booth.people.some((b) => b.id === p.id && b.camera) && videos.has(p.id)).map((p) => p.id);
  const seenKey = seen.join();

  useEffect(() => {
    if (beat !== "look") return;
    const snap = (el: HTMLVideoElement | null | undefined, person: string, key: string) => {
      if (!el || el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      saveCapture(id, key, takePhoto(el, ...slotSize(cast.length, cast.findIndex((p) => p.id === person))));
    };
    snap(video.current, me, captureKey(me, frame));
    // Their own sharper photos are on the way. These fill in until then, and for good if they never come.
    for (const other of seenKey.split(",")) snap(others.current.get(other), other, spareKey(captureKey(other, frame)));
    if (capturesOf(id).size) rememberTaken(id);
  }, [beat, frame, id, me, video]);

  useEffect(() => {
    if (rolling && stream) return record(stream, (clip) => saveCapture(id, clipKey(me, frame), clip));
  }, [rolling, frame, stream, id, me]);

  // Nobody expects to be on camera while they look at their photos. The waiting room turns it back on.
  const { pause } = camera;
  useEffect(() => {
    if (done) pause();
  }, [done, pause]);

  const photos = (n: number) =>
    cast.map((p) => {
      const photo = captures.get(captureKey(p.id, n)) ?? captures.get(spareKey(captureKey(p.id, n)));
      return typeof photo === "string" && <img key={p.id} src={photo} alt={p.name} />;
    });
  if (done) return <Reveal booth={booth} round={round} me={me} captures={captures} photos={photos} heading={heading} mic={booth.people.length > 1 && booth.people.some((p) => p.id === me) && <MicButton mic={camera.mic} />} />;

  // The group exactly as it will print, so people can pose together.
  const stills = beat === "look" ? photos(frame) : [];
  const people = cast.map((p) => {
    const theirs = seen.includes(p.id) && videos.get(p.id);
    return p.id === me ? stream && <Video stream={stream} ref={video} /> : theirs && <Video stream={theirs} label={`${p.name}, live`} ref={(el) => void (el ? others.current.set(p.id, el) : others.current.delete(p.id))} />;
  });
  const over = cast.map((p, i) => (p.id === me && !stream ? <TurnOn key={p.id} camera={camera} small={cast.length > 1} /> : stills[i]));
  return (
    <main className="shoot">
      {rolling && seen.map((other) => <Filming key={other} stream={videos.get(other)!} round={id} clip={spareKey(clipKey(other, frame))} />)}
      <h1 ref={heading} tabIndex={-1} className="sr-only">Taking your photos</h1>
      {/* Covers the screen, and anyone's tap counts for everyone. Stays while counting, so it keeps keyboard focus for the next photo. */}
      <button
        ref={starter}
        type="button"
        className="starter"
        aria-label={`Start the count for photo ${frame + 1} of ${frames}`}
        aria-disabled={beat !== "ready"}
        onClick={() => beat === "ready" && act(booth.code, "tap")}
      />
      <div className="viewfinder">
        <GroupFrame pose={frame} people={people} over={over} />
        {beat === "look" && people.some(Boolean) && <Shutter key={frame} />}
      </div>
      <div className="cue">
        <p key={`${frame}${beat}`} className={`beat ${typeof beat === "number" ? "" : beat}`} aria-hidden="true">
          {beat === "ready" ? "Ready?" : beat === "smile" ? "Smile!" : beat === "look" ? (stream ? "Got it." : "Click!") : beat}
        </p>
        <p className="tally">Photo {frame + 1} of {frames}</p>
        <p className="sr-only" aria-live="assertive">{beat === "smile" ? "Smile!" : typeof beat === "number" && beat}</p>
        {/* Takes the place of the pose idea, so it is on screen on small phones too. */}
        {(cast.length > 1 || !stream) && <CameraProblem camera={camera} />}
        <p className="idea" role="status">
          <span className="sr-only">Photo {frame + 1} of {frames}. </span>
          {!stream ? "Your paper double’s on." : beat === "look" ? (frame + 1 < frames ? "Nice one." : "That’s all of them.") : (cast.length === 1 ? ONE_CAMERA_IDEAS : POSE_IDEAS).at(frame && frame === frames - 1 ? -1 : frame)}
        </p>
        <p className={beat === "ready" ? "go" : "go counting"} aria-hidden="true"><span className="button red">Tap anywhere</span></p>
      </div>
      <div className="developing" aria-hidden="true">
        <Sheet
          theme={FIRST_THEME}
          layout={booth.layout}
          print={printOf(booth, round)}
          frame={(n) => (n < frame || photos(n).some(Boolean) ? <GroupFrame pose={n} people={photos(n)} /> : <div className="split unexposed" />)}
        />
      </div>
    </main>
  );
}

type RevealProps = Pick<Props, "booth" | "round" | "me"> & {
  captures: Captures;
  photos: (frame: number) => React.ReactNode[];
  heading: React.RefObject<HTMLHeadingElement | null>;
  mic: React.ReactNode;
};

const printOf = (booth: Booth, round: Round) => ({ names: round.cast.map((p) => p.name), at: round.at });

export const listNames = (people: { name: string }[]) => new Intl.ListFormat("en").format(people.map((p) => p.name));

function Reveal({ booth, round, me, captures, photos, heading, mic }: RevealProps) {
  const isHost = booth.hostId === me;
  const [design, setDesign] = useDesign(booth, round);
  const [editing, setEditing] = useState(false);
  const low = useRef<Low>(new WeakMap());
  const asking = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    act(booth.code, editing ? "decorating" : "decorated"); // The second also after a crash with the editor open.
  }, [editing, booth.code]);
  useEffect(() => void openDarkroom(), []);
  // The file is redrawn once they finish, not on every nudge.
  const [printed, setPrinted] = useState(design);
  const latecomers = booth.people.filter((p) => !round.cast.some((c) => c.id === p.id));

  const busy = booth.people.filter((p) => p.decorating && p.id !== me);
  const unsaved = round.cast.filter((p) => !round.saved.includes(p.id)).sort((a, b) => Number(b.id === me) - Number(a.id === me));
  const again = () => act(booth.code, "clear");

  return (
    <main className="reveal">
      <Keepsakes
        booth={booth}
        round={round}
        me={me}
        captures={captures}
        photos={photos}
        design={printed}
        onDecorate={() => setEditing(true)}
        print={<DecoratedSheet design={design} layout={booth.layout} print={printOf(booth, round)} photos={photos} />}
        intro={
          <>
            <h1 ref={heading} tabIndex={-1}>{round.cast.length === 1 ? "Look at you." : round.cast.length === 2 ? "Look at you two." : "Look at you all."} <Ticks /></h1>
            <p className="lead">Good pics. Bad poses. Great memories.</p>
            <p className="sr-only">In the photos and the video: {listNames(round.cast)}.</p>
          </>
        }
      >
        {(settled) => (
          <>
            {isHost && latecomers.length > 0 && <p className="host-note" role="status">{listNames(latecomers)} {latecomers.length === 1 ? "is" : "are"} waiting for the next set.</p>}
            {isHost && settled && <button type="button" className="button line" onClick={() => (unsaved.length || busy.length ? asking.current!.showModal() : again())}><Icon name="camera" /> Take another set</button>}
          </>
        )}
      </Keepsakes>
      {isHost && (
        <dialog ref={asking} className="ask" aria-labelledby="ask-title" aria-describedby="ask-why">
          <h2 id="ask-title">Take another set?</h2>
          <p id="ask-why">
            {unsaved.length > 0 && `${listNames(unsaved.map((p) => (p.id === me ? { name: "You" } : p)))} ${unsaved.length === 1 && unsaved[0].id !== me ? "hasn’t" : "haven’t"} saved yet. `}
            {busy.length > 0 && `${listNames(busy)} ${busy.length === 1 ? "is" : "are"} still decorating. `}
            A new set clears these photos and the video{round.cast.length > 1 && " for everyone"}.
          </p>
          {/* The safe choice comes first, so it gets the focus. */}
          <form method="dialog" className="actions">
            <button className="button dark">Keep these</button>
            <button className="button line" onClick={again}>Take another set</button>
          </form>
        </dialog>
      )}
      {editing && (
        <Editor
          booth={booth}
          print={printOf(booth, round)}
          photos={photos}
          design={design}
          onChange={setDesign}
          low={low.current}
          mic={mic}
          onDone={() => {
            if (!same(design, printed)) act(booth.code, "unsaved");
            setPrinted(design);
            setEditing(false);
          }}
        />
      )}
    </main>
  );
}

const same = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);

/** Each person decorates their own copy. It lasts as long as the tab, so a reload doesn't lose it. */
function useDesign(booth: Booth, round: Round) {
  const key = `frame:${booth.code}-${round.at}`;
  const [design, setDesign] = useState<Design>(() => {
    const kept = sessionStorage.getItem(key);
    if (!kept) return BARE;
    const saved: Design = JSON.parse(kept);
    // Frames and filters get retired while someone's tab is still open.
    return { ...saved, theme: THEMES.some(({ id }) => id === saved.theme) ? saved.theme : BARE.theme, look: LOOKS.some(({ id }) => id === saved.look) ? saved.look : BARE.look };
  });
  useEffect(() => sessionStorage.setItem(key, JSON.stringify(design)), [key, design]);
  return [design, setDesign] as const;
}

/** Rebuilds `make`'s result whenever `key` changes, and drops results that are out of date. Work stops while not `able`, but what is made stays. */
function useMade<T>(key: string, make: (signal: AbortSignal) => Promise<T>, able = true) {
  const [made, setMade] = useState<{ key: string; value?: T; failed?: true }>();
  const latest = useRef(make);
  useEffect(() => void (latest.current = make));
  const job = able || made?.key === key ? key : "";
  useEffect(() => {
    if (!job) return;
    const run = new AbortController();
    latest.current(run.signal).then(
      (value) => !run.signal.aborted && setMade({ key: job, value }),
      () => !run.signal.aborted && setMade({ key: job, failed: true }),
    );
    return () => run.abort();
  }, [job]);
  return made?.key === key ? made : undefined;
}

/** False while the person is in another tab or app, where browsers freeze video. */
const useVisible = () =>
  useSyncExternalStore(
    (notify) => {
      document.addEventListener("visibilitychange", notify);
      return () => document.removeEventListener("visibilitychange", notify);
    },
    () => !document.hidden,
    () => true,
  );

/** How long to wait for the next clip before making the video with what is here. */
const CLIP_WAIT_MS = 8_000;

type KeepsakesProps = Pick<RevealProps, "booth" | "round" | "me" | "captures" | "photos"> & {
  design: Design;
  onDecorate: () => void;
  print: React.ReactNode;
  intro: React.ReactNode;
  children: (settled: boolean) => React.ReactNode;
};

/** Makes the two files as soon as the last photo is taken, then lets the person save them. */
function Keepsakes({ booth, round, me, captures, photos, design, onDecorate, print: shown, intro, children }: KeepsakesProps) {
  const source = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const visible = useVisible();
  const [printTries, setPrintTries] = useState(0);
  const [filmTries, setFilmTries] = useState(0);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), CLIP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [captures.size]);
  const decorated = !same(design, BARE);
  const saved = round.saved.includes(me);
  const [where, setWhere] = useState(""); // Where the files went, right after saving.
  useEffect(() => setWhere(""), [design]);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);

  const frames = framesOf(booth.layout);
  const clips = Array.from({ length: frames }, (_, n) =>
    round.cast.map((p) => [captures.get(clipKey(p.id, n)), captures.get(spareKey(clipKey(p.id, n)))].filter((clip) => clip instanceof Blob)),
  );
  // Better to start once, with everyone's own clips, than to start over as each one lands.
  const expecting = !waited && round.cast.some((p) => booth.people.some((b) => b.id === p.id) && clips.some((_, n) => captures.has(spareKey(clipKey(p.id, n))) && !captures.has(clipKey(p.id, n))));
  const sizes = clips.flat().map((takes) => takes.map((clip) => clip.size).join("/"));
  const reels: Reel[] = clips.flatMap((people, frame) => people.flatMap((takes, person) => (takes.length ? { takes, shows: [{ frame, person }] } : [])));
  const count = reels.length;
  const stills = [...captures].filter(([, data]) => typeof data === "string").map(([key, data]) => `${key}:${(data as string).length}`);
  const sheet = () => source.current!.querySelector<HTMLElement>(".sheet")!;
  const print = useMade(`print ${stills} ${JSON.stringify(design)} ${printTries}`, () => printSheet(sheet()));
  // Joining takes the longest and doesn't depend on the frame, so it only happens once.
  const mustJoin = !expecting && count > AT_ONCE;
  const joined = useMade(mustJoin ? `${sizes} ${filmTries}` : "", (signal) => joinClips(sheet(), reels, signal), visible);
  const ready = mustJoin ? joined?.value : count && !expecting ? reels : undefined;
  const film = useMade(ready ? `${sizes} ${stills} ${design.theme} ${filmTries}` : "", async (signal) => {
    const { offsetWidth, offsetHeight } = sheet();
    return { blob: await filmSheet(sheet(), ready!, signal), ratio: offsetWidth / offsetHeight };
  }, visible);
  const filmFailed = film?.failed || joined?.failed;

  const filmUrl = useObjectUrl(film?.value?.blob);
  useEffect(() => {
    // A phone saving battery may only play it after a tap.
    if (playing) player.current?.play().catch((error) => error.name === "NotAllowedError" && setPlaying(false));
    else player.current?.pause();
  }, [playing, filmUrl]);

  const file = (blob: Blob, what: string) => new File([blob], `123smile-${booth.code}-${what}.${blob.type.includes("png") ? "png" : blob.type.includes("mp4") ? "mp4" : "webm"}`, { type: blob.type.split(";")[0] });
  const photoFile = print?.value && file(print.value, "photos");
  const videoFile = film?.value && file(film.value.blob, "video");
  const saving = useRef(false);
  const save = async (...files: File[]) => {
    if (saving.current) return; // A double tap.
    saving.current = true;
    const how = await saveFiles(files).finally(() => (saving.current = false));
    if (how === "cancelled") return;
    const other = files.length > 1 || !photoFile || !videoFile ? "" : `The ${files[0] === photoFile ? "video is" : "photos are"} still here if you want ${files[0] === photoFile ? "it" : "them"}.`;
    setWhere(`${how === "shared" ? "" : files.length > 1 ? "Check your downloads for two files. If one is missing, use the buttons above." : "Check your downloads."} ${other}`.trim());
    act(booth.code, "saved");
  };
  const isHost = booth.hostId === me;
  const noVideo = filmFailed || (!count && (waited || !stills.length));
  const waiting = !videoFile && !noVideo;
  const seconds = roundSeconds(mustJoin && !joined ? Math.ceil(count / AT_ONCE) + 1 : 1);
  const readyWords = videoFile && photoFile ? "Your photos and video are ready." : "";
  const [reloaded] = useState(() => lostToReload(`${booth.code}-${round.at}`, captures));
  const gone = reloaded && !stills.length;
  const status = gone ? "This page was closed or reloaded, so the photos and video are gone."
    : waiting ? `Your video takes about ${seconds} seconds. Keep this page open.`
    : saved ? ""
    : noVideo && !filmFailed && photoFile ? "No video this time. No clips came through."
    : readyWords;

  return (
    <>
      <div className={`prints layout-${booth.layout}`} style={{ "--height": paperOf(design.theme, booth.layout).height } as CSSProperties}>
        <Scraps />
        <div className="reveal-sheet">{shown}</div>
        {!noVideo && (
          <div className="reveal-video">
            {filmUrl && film?.value ? (
              // iPhones show nothing before it plays, unless it starts just past the beginning.
              <button type="button" className={playing ? "film" : "film paused"} aria-label={playing ? "Pause your moving strip" : "Play your moving strip"} onClick={() => setPlaying(!playing)}>
                <video ref={player} src={`${filmUrl}#t=0.001`} style={{ aspectRatio: film.value.ratio }} muted loop playsInline />
              </button>
            ) : (
              <Making key={`${design.theme} ${mustJoin}`} seconds={seconds}><DecoratedSheet design={{ ...BARE, theme: design.theme }} layout={booth.layout} print={printOf(booth, round)} photos={photos} /></Making>
            )}
            <p className="film-note">{filmUrl ? "This one moves!" : "Your video, developing"}</p>
          </div>
        )}
      </div>
      <div className="reveal-copy">
        {intro}
        <div className="save">
          <button type="button" className="button red" onClick={onDecorate}><Icon name="pen" /> {decorated ? "Keep decorating" : "Decorate your photos"}</button>
          {print?.failed ? (
            <button type="button" className="button dark" onClick={() => setPrintTries(printTries + 1)}>Try the photos again</button>
          ) : photoFile && !waiting ? (
            <button type="button" className="button dark" onClick={() => save(...[photoFile, videoFile].filter((f) => f !== undefined))}>
              <Icon name="save" /> {videoFile ? "Save photos and video" : "Save photos"}
            </button>
          ) : (
            <button type="button" className="button dark" disabled>{photoFile ? "Finishing your video" : "Printing your photos"}</button>
          )}
          {!noVideo && (
            <div className="actions">
              <button type="button" className="button line small" disabled={!photoFile} onClick={() => save(photoFile!)}><Icon name="photo" /> Save photos only</button>
              <button type="button" className="button line small" disabled={!videoFile} onClick={() => save(videoFile!)}><Icon name="film" /> Save video only</button>
            </div>
          )}
          {!saved && !gone && <p className="deadline">{isHost ? "Save them before you go. They’re gone once you leave or close this page." : `Save them now. They’re gone once you leave or close this page, or when ${booth.hostName ?? "the host"} starts another set.`}</p>}
          {/* The Save button already shows that they are ready, so only screen readers need the words. */}
          <p role="status" className={status === readyWords && !saved ? "sr-only" : undefined}>{saved && !waiting && <strong>Yours to keep.</strong>} {status || where}</p>
          {print?.failed && <p className="error" role="alert"><Icon name="alert" />We couldn&rsquo;t put your photos together.</p>}
          {filmFailed && (
            <p className="error" role="alert">
              <Icon name="alert" />
              <span>We couldn&rsquo;t put your video together. <button type="button" className="text-link" onClick={() => setFilmTries(filmTries + 1)}>Try again</button></span>
            </p>
          )}
        </div>
        {children(!waiting)}
      </div>

      {/* Upright and full size, so the files are drawn from the same layout people see. */}
      <div className="print-source" ref={source} aria-hidden="true">
        <DecoratedSheet design={design} layout={booth.layout} print={printOf(booth, round)} photos={photos} />
      </div>
    </>
  );
}

/** The strip starts dark and comes up over the time the video needs. The time is fixed at the start, so it never jumps. */
function Making({ seconds, children }: { seconds: number; children: React.ReactNode }) {
  const [takes] = useState(seconds);
  return <div className="making" style={{ "--takes": `${takes}s` } as CSSProperties} aria-hidden="true">{children}</div>;
}

function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const next = URL.createObjectURL(blob);
    setUrl(next);
    // A looping video may still be reading the old file for a moment after it leaves the page.
    return () => void setTimeout(() => URL.revokeObjectURL(next), 2_000);
  }, [blob]);
  return url;
}

/** For someone who came in after the count began. */
export function Late({ booth, round, isHost }: Pick<Props, "booth" | "round"> & { isHost: boolean }) {
  const { beat } = usePhase(round, framesOf(booth.layout));
  if (isHost && round.shots.length && booth.away.length)
    return (
      <main className="notice">
        <h1>Hold the curtain.</h1>
        <p role="status">{listNames(booth.away.map((name) => ({ name })))} stepped out without saving the last set. Give them a few minutes, then you can start fresh.</p>
      </main>
    );
  if (isHost)
    return (
      <main className="notice">
        <h1>They&rsquo;ve all left.</h1>
        <p role="status">The booth is yours now. Start fresh whenever you like.</p>
        <div className="actions"><button type="button" className="button red" onClick={() => act(booth.code, "clear")}>Start fresh <Icon name="arrow" /></button></div>
      </main>
    );
  return (
    <main className="notice">
      <h1>{beat === "done" ? "You’re in the next one." : "They started without you."}</h1>
      <p role="status">{beat === "done" ? `They just finished. ${booth.hostName} can see you’re waiting.` : "They’re posing right now. Fix your hair, you’re in the next set."}</p>
    </main>
  );
}
