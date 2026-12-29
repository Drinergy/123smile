import { FIRST_THEME, type ThemeId } from "./booth.ts";

/** Rows of red, green, blue: how much of each channel goes in, then what is added (0 to 1). */
export type Matrix = readonly (readonly [number, number, number, number])[];
/** Colors are mixed first. Then each channel follows its curve, like film: evenly spaced points from black to white. Used by the page and the saved file. */
export type Look = { matrix: Matrix; curves: readonly [red: readonly number[], green: readonly number[], blue: readonly number[]] };

/** More or less color, without changing how bright anything is. */
const color = (much: number): Matrix => {
  const gray = [0.2126, 0.7152, 0.0722].map((n) => n * (1 - much));
  return [0, 1, 2].map((row) => [0, 1, 2].map((c) => gray[c] + (row === c ? much : 0)).concat(0) as unknown as Matrix[number]);
};
/** Skin comes from red and green, so blemishes stay soft when blue counts for little. */
const GRAY: Matrix = [[0.38, 0.55, 0.07, 0], [0.38, 0.55, 0.07, 0], [0.38, 0.55, 0.07, 0]];

export const LOOKS = [
  { id: "plain", label: "As it was", look: null },
  { id: "bright", label: "Booth light", look: { matrix: color(0.94), curves: [[0.03, 0.34, 0.63, 0.86, 1], [0.03, 0.335, 0.625, 0.86, 1], [0.045, 0.345, 0.635, 0.875, 1]] } },
  { id: "soft", label: "Soft film", look: { matrix: color(0.86), curves: [[0.06, 0.3, 0.57, 0.8, 0.965], [0.06, 0.29, 0.55, 0.785, 0.955], [0.075, 0.285, 0.525, 0.75, 0.92]] } },
  { id: "gold", label: "Gold film", look: { matrix: color(1.08), curves: [[0.025, 0.28, 0.575, 0.83, 0.99], [0.03, 0.26, 0.535, 0.785, 0.96], [0.045, 0.235, 0.465, 0.69, 0.87]] } },
  { id: "night", label: "Night shift", look: { matrix: color(0.92), curves: [[0.01, 0.195, 0.5, 0.8, 0.99], [0.035, 0.235, 0.505, 0.775, 0.965], [0.075, 0.28, 0.52, 0.745, 0.91]] } },
  { id: "faded", label: "Old album", look: { matrix: color(0.68), curves: [[0.15, 0.34, 0.565, 0.775, 0.93], [0.125, 0.315, 0.54, 0.75, 0.9], [0.13, 0.295, 0.495, 0.685, 0.82]] } },
  { id: "silver", label: "Silver print", look: { matrix: GRAY, curves: [[0.015, 0.22, 0.52, 0.81, 0.985], [0.015, 0.22, 0.52, 0.81, 0.985], [0.015, 0.22, 0.52, 0.81, 0.985]] } },
  { id: "coin", label: "Coin booth", look: { matrix: GRAY, curves: [[0.075, 0.235, 0.56, 0.84, 0.985], [0.055, 0.205, 0.525, 0.805, 0.955], [0.04, 0.17, 0.475, 0.745, 0.885]] } },
] as const satisfies readonly { id: string; label: string; look: Look | null }[];

export type LookId = (typeof LOOKS)[number]["id"];
export const lookOf = (id: LookId): Look | null => LOOKS.find((l) => l.id === id)!.look;

/** Recolors pixels the way the page's SVG filter does. Safari has no canvas filters. */
export function develop(data: Uint8ClampedArray, { matrix, curves }: Look) {
  const tables = curves.map((points) =>
    Uint8ClampedArray.from({ length: 256 }, (_, v) => {
      const at = (v / 255) * (points.length - 1);
      const from = Math.min(Math.floor(at), points.length - 2);
      return 255 * (points[from] + (at - from) * (points[from + 1] - points[from]));
    }),
  );
  const mixed = new Uint8ClampedArray(3); // Rounds, and keeps to 0 to 255.
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) mixed[c] = matrix[c][0] * data[i] + matrix[c][1] * data[i + 1] + matrix[c][2] * data[i + 2] + matrix[c][3] * 255;
    for (let c = 0; c < 3; c++) data[i + c] = tables[c][mixed[c]];
  }
}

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

const SIZES = { sticker: [8, 80], text: [1.5, 30] } as const;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The biggest size, up to `size`, that keeps a line of handwriting on the sheet. `width` is how wide it is at size 1. */
export const fitWords = (width: number, size: number) => Math.min(size, 90 / width);

/** Keeps an item's middle on the sheet and its size sensible. Photos start `top` down a sheet that is `height` tall, in the same units. */
export function settle<T extends Item>(item: T, { top, height }: { top: number; height: number }): T {
  const [low, high] = SIZES[item.kind];
  return { ...item, x: clamp(item.x, 0, 100), y: clamp(item.y, -top, height - top), size: clamp(item.size, low, high), turn: ((((item.turn + 180) % 360) + 360) % 360) - 180 };
}
