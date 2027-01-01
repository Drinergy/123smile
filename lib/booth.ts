export const MAX_PEOPLE = 4;

/** What a frame prints: who is in the photos, and when. Never the booth code, which lets anyone who sees the photo walk in. */
export type Printed = { names: string[]; at?: number };

/** Four long names in one line would be too small to read. */
export function together(names: string[], and = " & ") {
  const all = [names.slice(0, -1).join(", "), names.at(-1)].filter(Boolean).join(and);
  return all.length <= 36 ? all : `${names[0]}${and}${names.length - 1} more`;
}
const day = ({ at }: Printed) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Today");
/** The day again, as the number on a ticket: 291226. */
const number = ({ at }: Printed) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }).replaceAll("/", "") : "123");
const COUNT = ["One", "Two", "Three", "Four"];
/** The day and the month, in the middle of a postmark. */
const postmark = (p: Printed) => day(p).toUpperCase().split(" ").slice(0, 2);
/** The two lines of letters at the bottom of a passport. */
const readable = (words: string) => words.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "<").slice(0, 30).padEnd(30, "<");

type Line = string | { left: string } | { right: string };
/** Where the photos lie, in hundredths of the sheet's width: the room above, below, beside and between them. `mount` is the card around each one, above, beside and below, in hundredths of the card's own width. */
type Cut = { top: number; base: number; side?: number; gap?: number; mount?: readonly [above: number, beside: number, below: number] };
type Theme = { id: string; label: string; cut: Cut; lines: (print: Printed) => Line[] };
/** `lines` are centered unless they say otherwise. Where each one goes, and the paper, are in app/themes.css. */
export const THEMES = [
  { id: "studio", label: "Studio", cut: { top: 9, base: 17 }, lines: (p) => [{ left: "1 2 3 SMILE!" }, { right: day(p) }] },
  { id: "newyear", label: "New Year 2027", cut: { top: 13, base: 52, side: 9.5, gap: 2, mount: [2.85, 2.85, 2.85] }, lines: () => [] },
  { id: "cat", label: "Long cat", cut: { top: 53, base: 26, side: 16, gap: 3.7 }, lines: () => [] },
  { id: "smiley", label: "Smiley", cut: { top: 39, base: 47, side: 10, gap: 3.4 }, lines: () => [] },
  { id: "ribbon", label: "Ribbon", cut: { top: 46, base: 27, side: 10.7, gap: 3.4 }, lines: (p) => [together(p.names), day(p)] },
  { id: "daisies", label: "Daisies", cut: { top: 14, base: 44, gap: 3.4, mount: [2.85, 2.85, 2.85] }, lines: () => [] },
  { id: "stamps", label: "Stamps", cut: { top: 9, base: 40, side: 8.7, gap: 5.6, mount: [4.84, 4.84, 15.3] }, lines: postmark },
  { id: "film", label: "Negative", cut: { top: 13, base: 13 }, lines: (p) => [{ left: "Smile 400" }, { right: `No. ${number(p)}` }, { left: together(p.names) }, { right: day(p) }] },
  { id: "ticket", label: "Ticket", cut: { top: 35, base: 26 }, lines: (p) => [`Admit ${COUNT[p.names.length - 1]}`, day(p), "Front row", number(p), { left: together(p.names) }, { left: "Keep this half." }] },
  { id: "frontpage", label: "Front page", cut: { top: 32, base: 30 }, lines: (p) => ["The Daily Smile", { left: day(p) }, { right: `Edition ${number(p)}` }, `${together(p.names)} ${p.names.length > 1 ? "seen together" : "seen smiling"}`, "Witnesses say nobody blinked."] },
  { id: "boarding", label: "Boarding pass", cut: { top: 34, base: 32 }, lines: (p) => [{ left: "Boarding pass" }, { right: "1 2 3 SMILE!" }, { left: "Here" }, { right: "There" }, { left: day(p) }, { right: `Gate ${number(p)}` }, { left: together(p.names) }] },
  { id: "passport", label: "Passport", cut: { top: 22, base: 32 }, lines: (p) => [{ left: "Republic of Smiles" }, { left: `Issued ${day(p)}` }, { left: together(p.names) }, readable(`P ${p.names.join(" ")}`), readable(`${number(p)} 1 2 3 smile`)] },
  { id: "gingham", label: "Gingham", cut: { top: 11, base: 30 }, lines: (p) => [together(p.names), day(p)] },
] as const satisfies readonly Theme[];

export const LAYOUTS = [
  { id: "one", label: "One big one", frames: 1, columns: 1 },
  { id: "two", label: "Two up", frames: 2, columns: 1 },
  { id: "strip", label: "Strip of three", frames: 3, columns: 1 },
  { id: "grid", label: "Grid of six", frames: 6, columns: 2 },
  // The rest of what Custom can make, up to two across and four down. More across makes faces too small with four people.
  { id: "four", label: "Strip of four", frames: 4, columns: 1 },
  { id: "pair", label: "Side by side", frames: 2, columns: 2 },
  { id: "square", label: "Grid of four", frames: 4, columns: 2 },
  { id: "eight", label: "Grid of eight", frames: 8, columns: 2 },
] as const;

export const framesOf = (layout: LayoutId) => LAYOUTS.find((l) => l.id === layout)!.frames;

export type ThemeId = (typeof THEMES)[number]["id"];
/** What every print wears until its owner picks a frame in the editor. */
export const FIRST_THEME: ThemeId = "studio";
export type LayoutId = (typeof LAYOUTS)[number]["id"];

/** A frame cut for a layout, in hundredths of the sheet's width. `photos` are 4 by 3 and `x` and `y` are their top left corners. */
export function paperOf(theme: ThemeId, layout: LayoutId) {
  const { top, base, side = 9, gap = 4, mount = [0, 0, 0] }: Cut = THEMES.find((t) => t.id === theme)!.cut;
  const { frames: count, columns } = LAYOUTS.find((l) => l.id === layout)!;
  const card = (100 - 2 * side - (columns - 1) * gap) / columns;
  const w = card * (1 - mount[1] / 50);
  const row = w * 0.75 + (card * (mount[0] + mount[2])) / 100 + gap;
  const photos = Array.from({ length: count }, (_, i) => ({ x: side + (i % columns) * (card + gap) + (card * mount[1]) / 100, y: top + Math.floor(i / columns) * row + (card * mount[0]) / 100, w }));
  return { top, base, side, gap, mount, columns, photos, height: top + (count / columns) * row - gap + base };
}
export type PaperCut = ReturnType<typeof paperOf>;

export type Person = { id: string; name: string; mic: boolean; camera: boolean; decorating: boolean };
/** As the database shows it, see `show_booth` in supabase/migrations/. */
export type Booth = {
  code: string;
  layout: LayoutId;
  version: number;
  /** The server's clock when it answered. */
  now: number;
  /** Whoever opened the booth. */
  ownerId: string;
  /** Whoever starts the photos: the owner, or someone else while the owner is out. */
  hostId: string;
  hostName: string | null;
  people: Person[];
  /** In the photos, not saved, and quiet for ten minutes at most. */
  away: string[];
  round: Round | null;
  /** The host cleared a set, so guests are told where it went. */
  cleared: boolean;
};

/** One set of photos. `shots` holds when each photo's count starts. The cast is fixed at the start, so nobody's place moves if someone leaves. */
export type Round = { at: number; shots: number[]; cast: { id: string; name: string }[]; saved: string[] };

// No 0/O or 1/I/L: people read these out loud.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE = new RegExp(`^[${ALPHABET}]{6}$`);

/** Long enough that nobody guesses their way into a booth, short enough to read out loud. */
export function newCode() {
  return Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => ALPHABET[n % ALPHABET.length]).join("");
}

/** Accepts a full invite link or just the code. */
export function parseCode(input: string) {
  const text = input.trim();
  const code = (text.match(/\/b\/(\w+)/)?.[1] ?? text).toUpperCase();
  return CODE.test(code) ? code : null;
}

/** Whoever is only away keeps their place. Same rule as `stay` in supabase/migrations/. */
export const isFull = (booth: Booth) => booth.people.length + booth.away.length >= MAX_PEOPLE;

const BEAT_MS = 1000;
/** Half a second into "smile", so nobody is caught saying "three". */
const SHUTTER_MS = 3500;
/** `act` in supabase/migrations/ waits this long between taps too. */
const CYCLE_MS = 5500;

export type Phase = { frame: number; beat: "ready" | 1 | 2 | 3 | "smile" | "look" | "done" };

/** Where a round is. Each photo waits as "ready" until someone taps, and is taken as "look" starts. */
export function phaseAt({ shots }: Pick<Round, "shots">, now: number, frames: number): Phase {
  if (!shots.length) return { frame: 0, beat: "ready" };
  const frame = shots.length - 1;
  const into = now - shots[frame];
  if (into < 0) return { frame, beat: "ready" };
  if (into >= CYCLE_MS) return frame + 1 < frames ? { frame: frame + 1, beat: "ready" } : { frame, beat: "done" };
  if (into >= SHUTTER_MS) return { frame, beat: "look" };
  return { frame, beat: ([1, 2, 3, "smile"] as const)[Math.floor(into / BEAT_MS)] };
}

export const roundSeconds = (frames: number) => Math.ceil((frames * CYCLE_MS) / 1000);

/** Pixels each person fills in a 1200 by 900 group photo. Matches the .of-N grids in globals.css. */
export function slotSize(people: number, seat: number): [number, number] {
  if (people === 1) return [1200, 900];
  if (people === 2 || (people === 3 && seat === 0)) return [600, 900];
  return [600, 450];
}

/** Where that person's place is in the same photo. */
export function placeOf(people: number, seat: number) {
  const [w, h] = slotSize(people, seat);
  if (people === 3 && seat > 0) return { x: 600, y: (seat - 1) * 450, w, h };
  return { x: (seat % 2) * 600, y: seat < 2 ? 0 : 450, w, h };
}
