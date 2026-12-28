import { useCallback, useEffect, useRef, useState } from "react";
import { MIC, type Mic } from "./call";

export type CameraState = "off" | "asking" | "on" | "blocked" | "missing";

/** Given a microphone that is still off, turning the camera on asks for both at once. */
export function useCamera(mic?: Mic) {
  const [state, setState] = useState<CameraState>("off");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const current = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const gone = useRef(false);
  const paused = useRef(false);
  const latest = useRef(mic);
  useEffect(() => void (latest.current = mic));

  const stop = useCallback(() => {
    request.current++;
    current.current?.getTracks().forEach((t) => t.stop());
    current.current = null;
    setStream(null);
    setState("off");
  }, []);

  const start = useCallback(async () => {
    paused.current = false;
    // Nothing would be left to turn it off again.
    if (gone.current) return false;
    const mine = ++request.current;
    setState("asking");
    try {
      if (!navigator.mediaDevices) throw new Error("No camera API");
      const video = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
      const withMic = latest.current?.state === "off";
      let micError: unknown;
      const both = await navigator.mediaDevices.getUserMedia({ video, audio: withMic && MIC }).catch((error) => {
        if (!withMic) throw error;
        micError = error; // A missing or blocked microphone shouldn't cost them the camera.
        return navigator.mediaDevices.getUserMedia({ video });
      });
      const next = new MediaStream(both.getVideoTracks());
      // The person left or cancelled while the browser was asking.
      if (mine !== request.current) {
        both.getTracks().forEach((t) => t.stop());
        return false;
      }
      if (micError) latest.current!.fail(micError);
      both.getAudioTracks().forEach((t) => latest.current!.adopt(t));
      current.current = next;
      next.getVideoTracks()[0].addEventListener("ended", stop);
      setStream(next);
      setState("on");
      return true;
    } catch (error) {
      if (mine === request.current) setState((error as Error).name === "NotAllowedError" ? "blocked" : "missing");
      return false;
    }
  }, [stop]);

  /** Turns the camera off for now. `resume` brings it back only if it was on. */
  const pause = useCallback(() => {
    const wasOn = current.current !== null;
    stop(); // Also drops a permission request that is still open.
    paused.current = wasOn;
  }, [stop]);
  const resume = useCallback(() => void (paused.current && start()), [start]);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop();
    };
  }, [stop]);

  return { state, stream, start, stop, pause, resume };
}

/** Fills the box from the middle of the picture, like `object-fit: cover`. */
export function drawCover(ctx: CanvasRenderingContext2D, source: CanvasImageSource, sourceW: number, sourceH: number, x: number, y: number, w: number, h: number, mirror = false) {
  const scale = Math.max(w / sourceW, h / sourceH);
  const cropW = w / scale;
  const cropH = h / scale;
  ctx.save();
  if (mirror) {
    ctx.translate(2 * x + w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, (sourceW - cropW) / 2, (sourceH - cropH) / 2, cropW, cropH, x, y, w, h);
  ctx.restore();
}

/** A mirrored, centre-cropped still, matching what the person sees. */
export function takePhoto(video: HTMLVideoElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  drawCover(canvas.getContext("2d")!, video, video.videoWidth, video.videoHeight, 0, 0, width, height, true);
  return canvas.toDataURL("image/jpeg", 0.82);
}
