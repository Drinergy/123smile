import type { MouseEvent, RefObject } from "react";
import type { useCamera } from "@/lib/useCamera";
import type { Mic } from "@/lib/call";
import { Icon, Paper } from "./art";
import { Video } from "./Video";

export type Camera = ReturnType<typeof useCamera> & { mic: Mic };
export type VideoRef = RefObject<HTMLVideoElement | null>;

type Props = { camera: Camera; video: VideoRef; look: number };

export function MicButton({ mic }: { mic: Mic }) {
  const does = mic.state === "on" ? "Mute your microphone" : mic.state === "muted" ? "Unmute your microphone" : "Turn on your microphone";
  return (
    <button type="button" className={mic.state === "muted" ? "round muted" : "round"} aria-label={does} title={does} disabled={mic.state === "asking"} onClick={mic.toggle}>
      <Icon name={mic.state === "on" ? "mic" : "micOff"} />
    </button>
  );
}

/** Microphone and camera. On your own picture, or in the header when the picture is of everyone, so they never cover a face. */
export function Controls({ camera }: { camera: Camera }) {
  return (
    <div className="controls">
      <MicButton mic={camera.mic} />
      {camera.stream && (
        <button
          type="button"
          className="round stop"
          aria-label="Turn off your camera"
          title="Turn off your camera"
          onClick={(event) => {
            camera.stop();
            // This button goes away, so from the keyboard, move on to the one that turns the camera back on.
            if (event.detail === 0) setTimeout(() => document.querySelector<HTMLElement>(":is(.viewfinder, .seat) .button")?.focus());
          }}
        >
          <Icon name="cameraOff" />
        </button>
      )}
    </div>
  );
}

/** Your camera, or your cut-paper stand-in with a button to turn it on. */
export function Viewfinder({ camera, video, look }: Props) {
  return (
    <div className="viewfinder">
      {camera.stream ? <Video stream={camera.stream} ref={video} /> : <Paper look={look} mood="wink" />}
      <Controls camera={camera} />
      {!camera.stream && <TurnOn camera={camera} />}
    </div>
  );
}

/** `small` is for a place in the group, where a long label would cover the face. */
export function TurnOn({ camera, small }: { camera: Camera; small?: boolean }) {
  const start = async (event: MouseEvent) => {
    const byKeyboard = event.detail === 0;
    if ((await camera.start()) && byKeyboard) setTimeout(() => document.querySelector<HTMLElement>(".round.stop")?.focus()); // This button is gone by then.
  };
  return (
    <button type="button" className={small ? "button light small" : "button light"} aria-label={small && camera.state !== "asking" ? "Turn on your camera" : undefined} onClick={start} disabled={camera.state === "asking"}>
      <Icon name="camera" /> {camera.state === "asking" ? (small ? "Allow camera" : "Waiting for permission") : small ? "Turn on" : camera.mic.state === "off" ? "Turn on camera and mic" : "Turn on camera"}
    </button>
  );
}

export function CameraProblem({ camera: { state, mic } }: { camera: Camera }) {
  const noCamera = state === "blocked" || state === "missing";
  if (!noCamera && mic.state !== "blocked" && mic.state !== "missing") return null;
  if (!noCamera)
    return (
      <p className="error" role="alert">
        <Icon name="alert" />
        {mic.state === "blocked" ? "Your browser is blocking the microphone, so nobody can hear you. Allow it in the address bar, then try again." : "We can’t find a microphone, so nobody can hear you. Check it’s plugged in, then try again."}
      </p>
    );
  return (
    <p className="error" role="alert">
      <Icon name="alert" />
      {state === "blocked" ? "Your browser is blocking the camera. Allow it in the address bar, then try again." : "We can’t find a camera. Check it’s plugged in and not in use by another app."}
    </p>
  );
}
