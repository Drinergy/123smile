import { FIRST_THEME, type ThemeId } from "./booth.ts";

/** Rows of red, green, blue: how much of each channel goes in, then what is added (0 to 1). Used by the page and the saved file. */
export type Matrix = readonly (readonly [number, number, number, number])[];

export const LOOKS = [
  { id: "plain", label: "As it was", matrix: null },
  { id: "mono", label: "Black and white", matrix: [[0.33, 0.65, 0.12, -0.05], [0.33, 0.65, 0.12, -0.05], [0.33, 0.65, 0.12, -0.05]] },
  { id: "golden", label: "Golden hour", matrix: [[1.1, 0.08, 0, 0.03], [0.04, 1, 0, 0.01], [0, 0.06, 0.72, 0]] },
  { id: "faded", label: "Left in the sun", matrix: [[0.66, 0.15, 0.02, 0.15], [0.05, 0.74, 0.02, 0.13], [0.05, 0.15, 0.6, 0.12]] },
  { id: "disposable", label: "Disposable", matrix: [[1.28, 0, 0, -0.12], [0, 1.24, 0.02, -0.08], [0, 0.08, 1.02, 0]] },
  { id: "rosy", label: "Rosy", matrix: [[1.04, 0.06, 0.06, 0.04], [0, 0.88, 0.05, 0.02], [0, 0.08, 0.94, 0.05]] },
] as const satisfies readonly { id: string; label: string; matrix: Matrix | null }[];

export type LookId = (typeof LOOKS)[number]["id"];
export const matrixOf = (look: LookId): Matrix | null => LOOKS.find((l) => l.id === look)!.matrix;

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

/** Positions and sizes are in hundredths of the sheet's width, so they hold at any size. x and y are the middle, and y counts from the top of the first photo, so changing the frame leaves everything on the same faces. */
type Placed = { id: number; x: number; y: number; size: number; turn: number };
export type Item = Placed & ({ kind: "sticker"; art: string } | { kind: "text"; words: string; ink: Ink });
export type Design = { theme: ThemeId; look: LookId; items: Item[] };
export const BARE: Design = { theme: FIRST_THEME, look: "plain", items: [] };

const SIZES = { sticker: [8, 80], text: [5, 30] } as const;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The biggest size, up to `size`, that keeps a line of handwriting on the sheet. Letters average 0.42 of their size. */
export const fitWords = (words: string, size: number) => Math.min(size, 90 / 0.42 / Math.max(1, words.length));

/** Keeps an item's middle on the sheet and its size sensible. Photos start `top` down a sheet that is `height` tall, in the same units. */
export function settle<T extends Item>(item: T, { top, height }: { top: number; height: number }): T {
  const [low, high] = SIZES[item.kind];
  return { ...item, x: clamp(item.x, 0, 100), y: clamp(item.y, -top, height - top), size: clamp(item.size, low, high), turn: ((((item.turn + 180) % 360) + 360) % 360) - 180 };
}
