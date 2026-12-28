export const MAX_PEOPLE = 6;

/** `foot` is printed at the bottom of the strip. The paper itself is in app/themes.css. */
export const THEMES = [
  { id: "cutouts", label: "Cutouts", foot: "1 2 3 SMILE!" },
  { id: "fiesta", label: "Fiesta", foot: "Fiesta!" },
  { id: "airmail", label: "Airmail", foot: "Wish you were here" },
  { id: "jeepney", label: "Jeepney", foot: "Barkada trip" },
  { id: "timezones", label: "Time zones", foot: "What time is it there?" },
  { id: "kilig", label: "Kilig", foot: "kilig!" },
  { id: "player2", label: "Player 2", foot: "Player 2 has joined" },
  { id: "calamansi", label: "Calamansi", foot: "Extra calamansi" },
  { id: "bloom", label: "In bloom", foot: "Look at us, blooming" },
  { id: "frontpage", label: "Front page", foot: "The Daily Smile" },
  { id: "picnic", label: "Picnic", foot: "Who brought the ants?" },
  { id: "birthday", label: "Birthday", foot: "Make a wish" },
] as const;

export const LAYOUTS = [
  { id: "one", label: "One big one", frames: 1 },
  { id: "two", label: "Two up", frames: 2 },
  { id: "strip", label: "Strip of three", frames: 3 },
  { id: "grid", label: "Grid of six", frames: 6 },
] as const;

export const framesOf = (layout: LayoutId) => LAYOUTS.find((l) => l.id === layout)!.frames;

export type ThemeId = (typeof THEMES)[number]["id"];
/** What every print wears until its owner picks a frame in the editor. */
export const FIRST_THEME: ThemeId = "cutouts";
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
