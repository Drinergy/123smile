export const MAX_PEOPLE = 6;

/** What a frame prints: who is in the photos, and when. Never the booth code, which lets anyone who sees the photo walk in. */
export type Printed = { names: string[]; at?: number };

/** Six long names in one line would be too small to read. */
export function together(names: string[], and = " & ") {
  const all = [names.slice(0, -1).join(", "), names.at(-1)].filter(Boolean).join(and);
  return all.length <= 36 ? all : `${names[0]}${and}${names.length - 1} more`;
}
const day = ({ at }: Printed) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Today");
/** The day again, as the number on a ticket or receipt: 291226. */
const number = ({ at }: Printed) => (at ? new Date(at).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }).replaceAll("/", "") : "123");
const COUNT = ["One", "Two", "Three", "Four", "Five", "Six"];
/** The two lines of letters at the bottom of a passport. */
const readable = (words: string) => words.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "<").slice(0, 30).padEnd(30, "<");

type Line = string | { left: string } | { right: string };
type Theme = { id: string; label: string; lines: (print: Printed) => Line[] };
/** `lines` are centered unless they say otherwise. Where each one goes, and the paper, are in app/themes.css. */
export const THEMES = [
  { id: "studio", label: "Studio", lines: (p) => [{ left: "1 2 3 SMILE!" }, { right: day(p) }] },
  { id: "dark", label: "After dark", lines: (p) => [{ left: day(p) }, { right: "1 2 3 SMILE!" }, together(p.names)] },
  { id: "film", label: "Negative", lines: (p) => [{ left: "Smile 400" }, { right: `No. ${number(p)}` }, { left: together(p.names) }, { right: day(p) }] },
  { id: "ticket", label: "Ticket", lines: (p) => [`Admit ${COUNT[p.names.length - 1]}`, day(p), "Front row", number(p), { left: together(p.names) }, { left: "Keep this half." }] },
  { id: "frontpage", label: "Front page", lines: (p) => ["The Daily Smile", { left: day(p) }, { right: `Edition ${number(p)}` }, `${together(p.names)} ${p.names.length > 1 ? "seen together" : "seen smiling"}`, "Witnesses say nobody blinked."] },
  { id: "boarding", label: "Boarding pass", lines: (p) => [{ left: "Boarding pass" }, { right: "1 2 3 SMILE!" }, { left: "Here" }, { right: "There" }, { left: day(p) }, { right: `Gate ${number(p)}` }, { left: together(p.names) }] },
  { id: "receipt", label: "Receipt", lines: (p) => ["1 2 3 SMILE!", `No. ${number(p)}`, day(p), { left: together(p.names) }, { right: `x${p.names.length}` }, { left: "Blinks" }, { right: "x0" }, { left: "Total" }, { right: "All smiles" }, "No refunds on faces made."] },
  { id: "passport", label: "Passport", lines: (p) => [{ left: "Republic of Smiles" }, { left: `Issued ${day(p)}` }, { left: together(p.names) }, readable(`P ${p.names.join(" ")}`), readable(`${number(p)} 1 2 3 smile`)] },
  { id: "route", label: "Jeepney", lines: (p) => [together(p.names, " – "), "Via 1 2 3 SMILE!", "Barya lang po sa umaga"] },
  { id: "gingham", label: "Gingham", lines: (p) => [together(p.names), day(p)] },
  { id: "curtain", label: "Curtain call", lines: (p) => [together(p.names), day(p)] },
  { id: "kilig", label: "Kilig", lines: (p) => [{ left: together(p.names) }, { right: day(p) }, "kilig"] },
] as const satisfies readonly Theme[];

export const LAYOUTS = [
  { id: "one", label: "One big one", frames: 1 },
  { id: "two", label: "Two up", frames: 2 },
  { id: "strip", label: "Strip of three", frames: 3 },
  { id: "grid", label: "Grid of six", frames: 6 },
] as const;

export const framesOf = (layout: LayoutId) => LAYOUTS.find((l) => l.id === layout)!.frames;

export type ThemeId = (typeof THEMES)[number]["id"];
/** What every print wears until its owner picks a frame in the editor. */
export const FIRST_THEME: ThemeId = "studio";
export type LayoutId = (typeof LAYOUTS)[number]["id"];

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
  if (people <= 4 || (people === 5 && seat < 2)) return [600, 450];
  return [400, 450];
}
