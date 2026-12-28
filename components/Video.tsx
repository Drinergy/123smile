import type { Ref } from "react";

/** Live video, mirrored like the photos, so everyone sees the group as it will print. */
export function Video({ stream, label = "Your camera", ref }: { stream: MediaStream; label?: string; ref?: Ref<HTMLVideoElement> }) {
  return (
    <video
      ref={(el) => {
        if (el && el.srcObject !== stream) {
          el.srcObject = stream;
          // Not the autoplay attribute: browsers pause those off screen, and the photo comes out black.
          el.play().catch(() => {});
        }
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      className="mirror"
      aria-label={label}
      muted
      playsInline
    />
  );
}
