import { FIRST_THEME, type PaperCut, type ThemeId } from "./booth.ts";
import type { FilterId } from "./looks.ts";

/** What each filter does to the photo is in lib/looks.ts. */
export const LOOKS = [
  { id: "plain", label: "As it was" },
  { id: "coin", label: "Coin booth" },
  { id: "tape", label: "Home video" },
  { id: "digicam", label: "Digicam 2003" },
  { id: "album", label: "Album 1974" },
  { id: "dreamy", label: "Dreamy" },
  { id: "news", label: "Newspaper" },
  { id: "inks", label: "Two inks" },
] as const satisfies readonly { id: "plain" | FilterId; label: string }[];
export type LookId = (typeof LOOKS)[number]["id"];

export const INKS = [
  { id: "#fffdf9", label: "White" },
  { id: "#1f1f1f", label: "Black" },
  { id: "#e65d48", label: "Red" },
  { id: "#ffd23f", label: "Yellow" },
  { id: "#2456a6", label: "Blue" },
] as const;
export type Ink = (typeof INKS)[number]["id"];
/** The edge around lettering, so it reads on any photo. */
export const edgeOf = (ink: Ink) => (ink === "#fffdf9" || ink === "#ffd23f" ? "#1f1f1f" : "#fffdf9");

/** Positions and sizes are in hundredths of the sheet's width, so they hold at any size. x and y are the middle, and y counts from below the room at the top of the frame. `carry` moves them when the frame changes. */
type Placed = { id: number; x: number; y: number; size: number; turn: number };
export type Item = Placed & ({ kind: "sticker"; art: string } | { kind: "text"; words: string; ink: Ink });
export type Design = { theme: ThemeId; look: LookId; items: Item[] };
export const BARE: Design = { theme: FIRST_THEME, look: "plain", items: [] };

const SIZES = { sticker: [8, 80], text: [1.5, 30] } as const;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The biggest size, up to `size`, that keeps a line of handwriting on the sheet. `width` is how wide it is at size 1. */
export const fitWords = (width: number, size: number) => Math.min(size, 90 / width);

/** Keeps an item's middle on the sheet and its size sensible. `top` is the room above the photos and `height` the whole sheet, in the same units. */
export function settle<T extends Item>(item: T, { top, height }: { top: number; height: number }): T {
  const [low, high] = SIZES[item.kind];
  return { ...item, x: clamp(item.x, 0, 100), y: clamp(item.y, -top, height - top), size: clamp(item.size, low, high), turn: ((((item.turn + 180) % 360) + 360) % 360) - 180 };
}

/** Puts an item on the same face in another frame, whose photos may be elsewhere and another size. */
export function carry<T extends Item>(item: T, from: PaperCut, to: PaperCut): T {
  const far = (photo: PaperCut["photos"][number]) => Math.hypot(item.x - photo.x - photo.w / 2, item.y + from.top - photo.y - photo.w * 0.375);
  const nearest = from.photos.reduce((best, photo, i) => (far(photo) < far(from.photos[best]) ? i : best), 0);
  const [was, now] = [from.photos[nearest], to.photos[nearest]];
  const grown = now.w / was.w;
  return { ...item, x: now.x + (item.x - was.x) * grown, y: now.y + (item.y + from.top - was.y) * grown - to.top, size: item.size * grown };
}
