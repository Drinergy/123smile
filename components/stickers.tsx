import type { ReactNode } from "react";

const INK = "#1f1f1f";
const RED = "#e65d48";
const WHITE = "#fffdf9";
const YELLOW = "#ffd23f";

type Sticker = { label: string; shape: ReactNode; detail?: ReactNode };

/** `shape` is the silhouette and gets the white die-cut edge. `detail` sits on top. */
export const STICKERS: Record<string, Sticker> = {
  shades: {
    label: "Sunglasses",
    shape: <path fill={INK} d="M8 36h84v7c-3 1-4 4-5 10-2 12-8 17-17 17-11 0-16-7-17-19h-6c-1 12-6 19-17 19-9 0-15-5-17-17-1-6-2-9-5-10Z" />,
    detail: <path fill="none" stroke={WHITE} strokeWidth="3.500" strokeLinecap="round" d="m22 57 9-12M31 58l5-7M62 57l9-12M71 58l5-7" />,
  },
  moustache: {
    label: "Moustache",
    shape: <path fill={INK} d="M50 45c6-11 20-11 26 0 4 7 9 8 16 3-2 15-15 22-26 19-8-2-13-7-16-12-3 5-8 10-16 12C23 70 10 63 8 48c7 5 12 4 16-3 6-11 20-11 26 0Z" />,
  },
  crown: {
    label: "Crown",
    shape: <path fill={YELLOW} d="M16 80 9 32l22 17 19-31 19 31 22-17-7 48Z" />,
    detail: <><path fill={RED} d="M15 70h70l-1.500 10H16.500Z" /><g fill={WHITE}><circle cx="33" cy="75" r="2.600" /><circle cx="50" cy="75" r="2.600" /><circle cx="67" cy="75" r="2.600" /></g></>,
  },
  party: {
    label: "Party hat",
    shape: <><path fill="#0e8f97" d="M50 16 79 82c-15 8-43 8-58 0Z" /><circle cx="50" cy="16" r="9" fill={YELLOW} /></>,
    detail: <path fill={WHITE} d="m43.500 31 21 18.500 4 9-30.500-15ZM31.500 58l44 16 3.500 8-.5.300-51.500-13.300Z" />,
  },
  bow: {
    label: "Bow",
    shape: <path fill={RED} d="M44 42C34 26 14 20 11 29c-3 13-3 29 0 42 3 9 23 3 33-13h12c10 16 30 22 33 13 3-13 3-29 0-42-3-9-23-3-33 13Z" />,
    detail: <><rect x="41" y="38" width="18" height="24" rx="6" fill="#b93b28" /><path fill="none" stroke="#b93b28" strokeWidth="3.500" strokeLinecap="round" d="M20 43q9 1 15 5M20 57q9-1 15-5M80 43q-9 1-15 5M80 57q-9-1-15-5" /></>,
  },
  kiss: {
    label: "Kiss",
    shape: <path fill="#d0202e" d="M9 48c10-6 19-21 29-21 6 0 9 4 12 4s6-4 12-4c10 0 19 15 29 21-8 18-24 28-41 28S17 66 9 48Z" />,
    detail: <path fill="none" stroke="#7d0f1a" strokeWidth="4" strokeLinecap="round" d="M19 48c12 3 20-3 31 1 11-4 19 2 31-1" />,
  },
  heart: {
    label: "Heart",
    shape: <path fill={RED} d="M50 87C20 65 10 50 10 34c0-12 9-21 20-21 9 0 16 5 20 13 4-8 11-13 20-13 11 0 20 9 20 21 0 16-10 31-40 53Z" />,
    detail: <path fill="none" stroke={WHITE} strokeWidth="5" strokeLinecap="round" d="M21 36c0-7 4-11 9-12" />,
  },
  star: { label: "Star", shape: <path fill={YELLOW} d="m50 9 12.500 26 28.500 4-20.500 20.500 5 29L50 75 24.500 88.500l5-29L9 39l28.500-4Z" /> },
  smiley: {
    label: "Smiley",
    shape: <circle cx="50" cy="50" r="39" fill={YELLOW} />,
    detail: <><ellipse cx="38" cy="41" rx="4" ry="6.500" fill={INK} /><ellipse cx="62" cy="41" rx="4" ry="6.500" fill={INK} /><path fill="none" stroke={INK} strokeWidth="4.500" strokeLinecap="round" d="M27 57c8 18 38 18 46 0" /></>,
  },
  hoy: {
    label: "Speech bubble",
    shape: <path fill="#a9b8aa" d="M12 17h76v47H50L31 85V64H12Z" />,
    // "HOY!", drawn, because pictures can't use the page's fonts.
    detail: <path fill="none" stroke={INK} strokeWidth="5.500" strokeLinecap="round" strokeLinejoin="round" d="M22 31v19M33 31v19M22 40.500h11M42 40.500a6.500 9.500 0 1 0 13 0a6.500 9.500 0 1 0-13 0ZM62 31l5.500 9.500L73 31M67.500 40.500V50M81 31v10M81 50v.1" />,
  },
  flower: {
    label: "Flower",
    shape: <g fill="#f79ab4"><circle cx="50" cy="26" r="16" /><circle cx="73" cy="43" r="16" /><circle cx="64" cy="70" r="16" /><circle cx="36" cy="70" r="16" /><circle cx="27" cy="43" r="16" /></g>,
    detail: <circle cx="50" cy="51" r="13" fill={YELLOW} />,
  },
  sparkle: { label: "Sparkle", shape: <path fill="#2456a6" d="M50 8c4 28 14 38 42 42-28 4-38 14-42 42-4-28-14-38-42-42 28-4 38-14 42-42Z" /> },
};

export function StickerArt({ art }: { art: string }) {
  const { shape, detail } = STICKERS[art];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g stroke={WHITE} strokeWidth="11" strokeLinejoin="round">{shape}</g>
      {shape}
      {detail}
    </svg>
  );
}
