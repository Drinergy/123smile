import { useCallback, useEffect, useRef, useState } from "react";
import { onCapture } from "./captures";
import { sharePrints, type Sharing } from "./share";
import { myId, mySecret } from "./me";
import { ask, wireTo } from "./wire";

export const MIC = { echoCancellation: true, noiseSuppression: true };

/** Your microphone. It never joins the camera's stream, so the clips and the saved video stay silent. */
export function useMic() {
  const [state, setState] = useState<"off" | "asking" | "on" | "muted" | "blocked" | "missing">("off");
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const current = useRef<MediaStreamTrack | null>(null);
  const gone = useRef(false);

  const adopt = useCallback((next: MediaStreamTrack) => {
    current.current?.stop();
    if (gone.current) return next.stop(); // Nothing would be left to turn it off again.
    current.current = next;
    next.addEventListener("ended", () => {
      if (current.current !== next) return;
      current.current = null;
      setTrack(null);
      setState("missing");
    });
    setTrack(next);
    setState("on");
  }, []);
  const fail = useCallback((error: unknown) => setState((error as Error).name === "NotAllowedError" ? "blocked" : "missing"), []);

  const toggle = useCallback(async () => {
    const mine = current.current;
    if (mine) {
      mine.enabled = !mine.enabled;
      return setState(mine.enabled ? "on" : "muted");
    }
    setState("asking");
    try {
      if (!navigator.mediaDevices) throw new Error("No microphone API");
      adopt((await navigator.mediaDevices.getUserMedia({ audio: MIC })).getAudioTracks()[0]);
    } catch (error) {
      fail(error);
    }
  }, [adopt, fail]);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      current.current?.stop();
      current.current = null;
    };
  }, []);

  return { state, track, toggle, adopt, fail };
}

export type Mic = ReturnType<typeof useMic>;

type Note = { n?: string } & ({ type: "hi"; again?: boolean } | { type: "offer" | "answer"; sdp: string });
type Peer = { pc: RTCPeerConnection; n: string; audio: HTMLAudioElement; video?: MediaStream; since: number };
type Tracks = [mic: MediaStreamTrack | null, camera: MediaStreamTrack | null];

const ICE = [{ urls: "stun:stun.cloudflare.com:3478" }]; // Tells each browser its public address, so most can connect directly.
const GATHER_MS = 2500; // A blocked network can take a minute to give up on one route. The quick ones are enough.
const CHECK_MS = 20_000;
const GREET_MS = 3000;
const LOOK_MS = 3000; // Without the live line. A call takes three notes, so every CHECK_MS is too slow.
const LATE_MS = 15_000;

const none = () => {}; // Closed while connecting, or offline. The next check says hi again.

/**
 * Live voice and video between everyone inside, one direct connection for each pair, which also carries their photos and clips.
 * They find each other through notes in the database, which only gives them to people with a seat and vouches for who wrote them.
 * Returns the others' video, and who can't be reached.
 */
export function useCall(code: string, me: string, seated: string[], sharing: Sharing, mic: MediaStreamTrack | null, camera: MediaStreamTrack | null) {
  const inside = seated.includes(me);
  const [videos, setVideos] = useState<ReadonlyMap<string, MediaStream>>(new Map());
  const [connected, setConnected] = useState<readonly string[]>([]);
  const peers = useRef(new Map<string, Peer>());
  const sending = useRef<Tracks>([mic, camera]);
  const current = useRef({ seated, sharing });
  const update = useRef(() => {});
  /** Only people shown inside get this person's voice and video, and are heard. */
  const give = (id: string, pc: RTCPeerConnection) => {
    const seen = current.current.seated.includes(id);
    peers.current.get(id)!.audio.muted = !seen;
    return Promise.all(pc.getSenders().map((sender, i) => sender.replaceTrack(seen ? sending.current[i] : null)));
  };
  useEffect(() => void (current.current = { seated, sharing }));
  useEffect(() => update.current(), [seated.join(), sharing?.id, sharing?.taken]);

  useEffect(() => {
    sending.current = [mic, camera];
    // Every connection has room for both from the start, so turning one on needs no new connection.
    for (const [id, { pc }] of peers.current) give(id, pc).catch(none);
  }, [mic, camera]);

  useEffect(() => {
    if (!inside || typeof RTCPeerConnection === "undefined") return;
    const all = peers.current;
    const wire = wireTo(code);
    const mine = { p_code: code, p_me: myId(), p_secret: mySecret() };
    const post = async (to: string | null, note: Note) => {
      await ask("send_note", { ...mine, p_to: to, p_note: note });
      if (to) wire.whisper(to, "note");
      else wire.send("note");
    };
    const hi = (to: string | null, again = false) => post(to, { type: "hi", again }).catch(none);
    const prints = sharePrints(() => current.current.sharing);

    /** More people means smaller places, so everyone sends less. The photos come from each person's own camera at full size. */
    const resize = () => {
      const smaller = all.size > 3 ? 3 : all.size > 1 ? 2 : 1;
      for (const { pc } of all.values()) {
        const sender = pc.getSenders()[1];
        const settings = sender?.getParameters();
        if (pc.connectionState !== "connected" || !settings?.encodings.length || settings.encodings[0].scaleResolutionDownBy === smaller) continue;
        settings.encodings[0].scaleResolutionDownBy = smaller;
        sender.setParameters(settings).catch(none);
      }
    };
    /** Only shows video that can arrive, or an unreachable friend is a black box. */
    const show = () => {
      const live = [...all].filter(([, { pc }]) => pc.connectionState === "connected" || pc.connectionState === "disconnected");
      setConnected(live.map(([id]) => id));
      setVideos(new Map(live.flatMap(([id, { video }]) => (video ? [[id, video]] : []))));
    };
    const drop = (id: string) => {
      const peer = all.get(id);
      if (!peer) return;
      all.delete(id);
      prints.remove(id);
      peer.pc.close();
      peer.audio.srcObject = null;
      resize();
      show();
    };
    const open = (id: string, n: string) => {
      drop(id);
      const pc = new RTCPeerConnection({ iceServers: ICE });
      prints.add(id, pc.createDataChannel("prints", { negotiated: true, id: 0 }));
      const peer: Peer = { pc, n, audio: new Audio(), since: Date.now() };
      pc.ontrack = (event) => {
        const stream = new MediaStream([event.track]);
        if (event.track.kind === "video") return void ((peer.video = stream), show());
        peer.audio.srcObject = stream;
        peer.audio.play().catch(none); // Blocked until the first tap, see `unlock`.
      };
      pc.onconnectionstatechange = () => {
        if (all.get(id) !== peer) return;
        peer.since = Date.now();
        if (pc.connectionState === "connected") resize();
        show();
        if (pc.connectionState !== "failed") return;
        drop(id);
        if (me < id) call(id).catch(none);
        else hi(id);
      };
      all.set(id, peer);
      return pc;
    };
    const describe = async (pc: RTCPeerConnection) => {
      await pc.setLocalDescription();
      if (pc.iceGatheringState !== "complete") await new Promise<void>((resolve) => {
        setTimeout(resolve, GATHER_MS);
        pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && resolve());
      });
      return pc.localDescription!.sdp;
    };
    // Of each pair, the lower id calls, so two people never call each other at once.
    const call = async (id: string) => {
      if (!current.current.seated.includes(id)) return;
      const n = crypto.getRandomValues(new Uint32Array(1)).join();
      const pc = open(id, n);
      for (const kind of ["audio", "video"]) pc.addTransceiver(kind);
      await give(id, pc);
      const sdp = await describe(pc);
      if (all.get(id)?.pc === pc) await post(id, { type: "offer", n, sdp }); // An old offer would end the call that replaced it.
    };
    const answer = async (id: string, n: string, sdp: string) => {
      const pc = open(id, n);
      await pc.setRemoteDescription({ type: "offer", sdp });
      pc.getTransceivers().forEach((line) => (line.direction = "sendrecv"));
      await give(id, pc);
      await post(id, { type: "answer", n, sdp: await describe(pc) });
    };

    type Heard = Note & { from: string; at?: number };
    let early: Heard[] = [];
    const hear = (note: Heard) => {
      const { from } = note;
      if (!current.current.seated.includes(from)) return void early.push({ at: Date.now(), ...note }); // Until this page shows them too.
      if (note.type === "hi") {
        if (note.again && all.get(from)?.pc.connectionState === "connected") return;
        if (me < from) call(from).catch(none);
        else hi(from, true);
      } else if (note.type === "offer") answer(from, String(note.n), note.sdp).catch(none);
      else {
        const peer = all.get(from);
        if (peer && peer.n === note.n) peer.pc.setRemoteDescription({ type: "answer", sdp: note.sdp }).catch(none);
      }
    };
    let taking = false;
    let more = false;
    const take = async () => {
      if (taking) return void (more = true);
      taking = true;
      do {
        more = false;
        const notes = await ask<Heard[]>("take_notes", mine).catch(() => {
          hi(null, true); // They may be gone from the database with the answer, so start over.
          return [];
        });
        if (!over) notes.forEach(hear);
      } while (more && !over);
      taking = false;
    };

    let over = false;
    let met = false;
    /** For when a note was lost. */
    const greetMissing = () => !over && current.current.seated.some((id) => id !== me && !all.has(id)) && hi(null, true);
    const offs = [
      wire.on("note", () => take()),
      onCapture(prints.offerAll),
      wire.ready(() => {
        hi(null, met);
        met = true;
        take();
      }),
    ];
    update.current = () => {
      prints.refresh();
      for (const [id, { pc }] of all) give(id, pc).catch(none);
      const now = early;
      early = [];
      now.forEach(hear);
      setTimeout(greetMissing, GREET_MS); // Someone who comes back may say hi before they have their seat again, and nobody gets it.
    };
    // Someone whose connection dropped for a moment gets until the second check to come back. Nobody without a seat keeps listening.
    const gone = new Set<string>();
    const check = setInterval(() => {
      const { seated } = current.current;
      early = early.filter(({ at }) => Date.now() - at! < CHECK_MS); // Whoever sent the others never came in.
      for (const [id, { pc, since }] of [...all]) {
        if (pc.connectionState !== "connected" && Date.now() - since > 2 * CHECK_MS) drop(id); // Its answer never came.
        else if (seated.includes(id)) gone.delete(id);
        else if (gone.delete(id)) drop(id);
        else gone.add(id);
      }
      take();
      greetMissing();
    }, CHECK_MS);
    const look = setInterval(() => {
      if (wire.live()) return;
      if (!met) hi(null);
      met = true;
      take();
    }, LOOK_MS);
    // After a reload, browsers keep sound off until the person taps or types.
    const unlock = () => {
      all.forEach(({ audio }) => audio.paused && audio.srcObject && audio.play().catch(none));
      // An iPhone saving battery keeps the others' picture still too.
      document.querySelectorAll<HTMLVideoElement>("video.mirror").forEach((video) => video.paused && video.play().catch(none));
    };
    addEventListener("pointerup", unlock);
    addEventListener("keydown", unlock);
    return () => {
      over = true;
      clearInterval(check);
      clearInterval(look);
      offs.forEach((off) => off());
      update.current = none;
      removeEventListener("pointerup", unlock);
      removeEventListener("keydown", unlock);
      wire.release();
      [...all.keys()].forEach(drop);
    };
  }, [code, me, inside]);

  // Connecting takes a few seconds, so give it a while before saying it doesn't work.
  const missing = inside ? seated.filter((id) => id !== me && !connected.includes(id)).join() : "";
  const [late, setLate] = useState("");
  useEffect(() => {
    setLate((old) => old.split(",").filter((id) => missing.split(",").includes(id)).join()); // Whoever got through starts over.
    if (!missing) return;
    const timer = setTimeout(() => setLate(missing), LATE_MS);
    return () => clearTimeout(timer);
  }, [missing]);

  return { videos, unreachable: missing ? missing.split(",").filter((id) => late.split(",").includes(id)) : [] };
}
