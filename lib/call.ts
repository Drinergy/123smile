import { useCallback, useEffect, useRef, useState } from "react";
import { onCapture } from "./captures";
import { sharePrints, type Sharing } from "./share";
import { server, wireTo } from "./wire";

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

type Note = { from: string; to?: string; n?: string } & ({ type: "hi"; again?: boolean } | { type: "bye" } | { type: "offer" | "answer"; sdp: string });
type Peer = { pc: RTCPeerConnection; n: string; audio: HTMLAudioElement };
type Tracks = [mic: MediaStreamTrack | null, camera: MediaStreamTrack | null];

const GATHER_MS = 2500; // A blocked network can take a minute to give up on one route. The quick ones are enough.

/**
 * Live voice and video between everyone inside, one direct connection for each pair, which also carries their photos and clips.
 * Returns the others' video. `seated` is everyone in the booth: a call from anyone else waits until they have a seat, so nobody listens in unseen.
 */
// shortcut: ids are not proven, so someone with the code could pose as a seated person. Add sign-in if booths ever hold more than a day's fun.
export function useCall(code: string, me: string, seated: string[], sharing: Sharing, mic: MediaStreamTrack | null, camera: MediaStreamTrack | null) {
  const inside = seated.includes(me);
  const [videos, setVideos] = useState<ReadonlyMap<string, MediaStream>>(new Map());
  const peers = useRef(new Map<string, Peer>());
  const sending = useRef<Tracks>([mic, camera]);
  const current = useRef({ seated, sharing });
  const update = useRef(() => {});
  useEffect(() => void (current.current = { seated, sharing }));
  useEffect(() => update.current(), [seated.join(), sharing?.id]);

  useEffect(() => {
    sending.current = [mic, camera];
    // Every connection has room for both from the start, so turning one on needs no new connection.
    for (const { pc } of peers.current.values()) pc.getSenders().forEach((sender, i) => sender.replaceTrack(sending.current[i]).catch(() => {}));
  }, [mic, camera]);

  useEffect(() => {
    if (!inside || typeof RTCPeerConnection === "undefined") return;
    const all = peers.current;
    const wire = wireTo(code);
    const post = (note: Note) => wire.send("call", note);
    const prints = sharePrints(() => current.current.sharing);
    const waiting = new Map<string, Note>();
    let iceServers: RTCIceServer[] = [];

    const ignore = () => {}; // Closed while connecting. Whoever comes back says hi again.
    /** More people means smaller places, so everyone sends less. The photos come from each person's own camera at full size. */
    const resize = () => {
      const smaller = all.size > 3 ? 3 : all.size > 1 ? 2 : 1;
      for (const { pc } of all.values()) {
        const sender = pc.getSenders()[1];
        const settings = sender?.getParameters();
        if (pc.connectionState !== "connected" || !settings?.encodings.length || settings.encodings[0].scaleResolutionDownBy === smaller) continue;
        settings.encodings[0].scaleResolutionDownBy = smaller;
        sender.setParameters(settings).catch(ignore);
      }
    };
    const drop = (id: string) => {
      const peer = all.get(id);
      if (!peer) return;
      all.delete(id);
      prints.remove(id);
      peer.pc.close();
      peer.audio.srcObject = null;
      resize();
      setVideos((now) => new Map([...now].filter(([who]) => who !== id)));
    };
    const open = (id: string, n: string) => {
      drop(id);
      const pc = new RTCPeerConnection({ iceServers });
      prints.add(id, pc.createDataChannel("prints", { negotiated: true, id: 0 }));
      const audio = new Audio();
      pc.ontrack = (event) => {
        const stream = new MediaStream([event.track]);
        if (event.track.kind === "video") return setVideos((now) => new Map(now).set(id, stream));
        audio.srcObject = stream;
        audio.play().catch(() => {}); // Blocked until the first tap, see `unlock`.
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") resize();
        if (pc.connectionState !== "failed" || all.get(id)?.pc !== pc) return;
        drop(id);
        if (me < id) call(id).catch(ignore);
        else post({ type: "hi", from: me, to: id });
      };
      all.set(id, { pc, n, audio });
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
    const send = (pc: RTCPeerConnection) => Promise.all(pc.getSenders().map((sender, i) => sender.replaceTrack(sending.current[i])));
    // Of each pair, the lower id calls, so two people never call each other at once.
    const call = async (id: string) => {
      const n = crypto.getRandomValues(new Uint32Array(1)).join();
      const pc = open(id, n);
      for (const kind of ["audio", "video"]) pc.addTransceiver(kind);
      await send(pc);
      post({ type: "offer", from: me, to: id, n, sdp: await describe(pc) });
    };
    const answer = async (id: string, n: string, sdp: string) => {
      const pc = open(id, n);
      await pc.setRemoteDescription({ type: "offer", sdp });
      pc.getTransceivers().forEach((line) => (line.direction = "sendrecv"));
      await send(pc);
      post({ type: "answer", from: me, to: id, n, sdp: await describe(pc) });
    };

    const hear = (data: Note) => {
      const { from, to } = data;
      if (to && to !== me) return;
      if (data.type !== "bye" && !current.current.seated.includes(from)) return void waiting.set(from, data);
      if (data.type === "bye") drop(from);
      else if (data.type === "hi") {
        if (data.again && all.get(from)?.pc.connectionState === "connected") return;
        if (me < from) call(from).catch(ignore);
        else if (!to) post({ type: "hi", from: me, to: from });
      } else if (data.type === "offer") answer(from, data.n!, data.sdp).catch(ignore);
      else {
        const peer = all.get(from);
        if (peer?.n === data.n) peer!.pc.setRemoteDescription({ type: "answer", sdp: data.sdp }).catch(ignore);
      }
    };
    update.current = () => {
      for (const [from, note] of waiting) if (current.current.seated.includes(from) && waiting.delete(from)) hear(note);
      prints.offerAll();
    };
    let met = false;
    const offs = [
      wire.on("call", hear),
      onCapture(prints.offerAll),
      wire.ready(async () => {
        if (server) iceServers = await fetch(`/api/ice?code=${code}`).then((answer) => answer.json()).catch(() => []);
        post({ type: "hi", from: me, again: met });
        met = true;
      }),
    ];
    // After a reload, browsers keep sound off until the person taps or types.
    const unlock = () => all.forEach(({ audio }) => audio.paused && audio.srcObject && audio.play().catch(() => {}));
    const bye = () => post({ type: "bye", from: me });
    addEventListener("pointerup", unlock);
    addEventListener("keydown", unlock);
    addEventListener("pagehide", bye);
    return () => {
      offs.forEach((off) => off());
      update.current = () => {};
      removeEventListener("pointerup", unlock);
      removeEventListener("keydown", unlock);
      removeEventListener("pagehide", bye);
      bye();
      wire.release();
      [...all.keys()].forEach(drop);
    };
  }, [code, me, inside]);

  return videos;
}
