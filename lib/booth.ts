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

export type ThemeId = (typeof THEMES)[number]["id"];
/** What every print wears until its owner picks a frame in the editor. */
export const FIRST_THEME: ThemeId = "cutouts";
export type LayoutId = (typeof LAYOUTS)[number]["id"];

export type Person = { id: string; name: string; decorating?: boolean; mic?: boolean; camera?: boolean };
export type Booth = {
  code: string;
  hostId: string;
  hostName?: string;
  layout: LayoutId;
  people: Person[];
  createdAt: number;
  round?: Round;
  /** The host cleared a set, so guests are told where it went. */
  cleared?: boolean;
};

/** One set of photos. `shots` holds when each photo's count starts. The cast is fixed at the start, so nobody's place moves if someone leaves. */
export type Round = { at: number; shots: number[]; cast: { id: string; name: string }[]; saved?: string[] };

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
  const code = (text.match(/\/b\/([^/?#\s]+)/)?.[1] ?? text).toUpperCase();
  return CODE.test(code) ? code : null;
}

export const isFull = (booth: Booth) => booth.people.length >= MAX_PEOPLE;

/** Adds the person, or updates them if they are already in. Returns the booth unchanged when it is full. */
export function withPerson(booth: Booth, person: Person): Booth {
  const known = booth.people.some((p) => p.id === person.id);
  if (!known && isFull(booth)) return booth;
  return {
    ...booth,
    hostName: person.id === booth.hostId ? person.name : booth.hostName,
    people: known ? booth.people.map((p) => (p.id === person.id ? person : p)) : [...booth.people, person],
  };
}

export const withoutPerson = (booth: Booth, id: string): Booth => ({
  ...booth,
  people: booth.people.filter((p) => p.id !== id),
});

/** Puts someone back after a reload, if they are in the photos. A full booth stays full, but they can still see their set. */
export function withReturning(booth: Booth, id: string): Booth {
  const seat = booth.round?.cast.find((p) => p.id === id);
  return seat && !booth.people.some((p) => p.id === id) ? withPerson(booth, seat) : booth;
}

/** Kept on the round, so it survives a reload and goes when the photos do. */
export const withSaved = (booth: Booth, id: string, saved: boolean): Booth =>
  booth.round ? { ...booth, round: { ...booth.round, saved: [...(booth.round.saved ?? []).filter((p) => p !== id), ...(saved ? [id] : [])] } } : booth;

export const withoutRound = (booth: Booth): Booth => ({ ...booth, round: undefined, cleared: true });

/** Tells the host who would lose work if they cleared the photos now. */
export const withDecorating = (booth: Booth, id: string, decorating: boolean): Booth => ({
  ...booth,
  people: booth.people.map((p) => (p.id === id ? { ...p, decorating } : p)),
});

/** Tells the others whether they can hear and see this person. */
export const withLive = (booth: Booth, id: string, live: { mic: boolean; camera: boolean }): Booth => ({
  ...booth,
  people: booth.people.map((p) => (p.id === id ? { ...p, ...live } : p)),
});

const BEAT_MS = 1000;
/** Half a second into "smile", so nobody is caught saying "three". */
const SHUTTER_MS = 3500;
const CYCLE_MS = 5500;

export type Phase = { frame: number; beat: "ready" | 1 | 2 | 3 | "smile" | "look" | "done" };

export const withRound = (booth: Booth, now: number): Booth => ({
  ...booth,
  cleared: undefined,
  round: { at: now, shots: [], cast: booth.people.map(({ id, name }) => ({ id, name })) },
});

/** Where a round is. Each photo waits as "ready" until someone starts its count, and is taken as "look" starts. */
export function phaseAt({ shots }: Pick<Round, "shots">, now: number, frames: number): Phase {
  if (!shots) return { frame: frames - 1, beat: "done" }; // Saved before each photo had its own start.
  if (!shots.length) return { frame: 0, beat: "ready" };
  const frame = shots.length - 1;
  const into = now - shots[frame];
  if (into < 0) return { frame, beat: "ready" };
  if (into >= CYCLE_MS) return frame + 1 < frames ? { frame: frame + 1, beat: "ready" } : { frame, beat: "done" };
  if (into >= SHUTTER_MS) return { frame, beat: "look" };
  return { frame, beat: ([1, 2, 3, "smile"] as const)[Math.floor(into / BEAT_MS)] };
}

/** Starts the count for the next photo, `lead` after the tap so it reaches every screen first. Extra taps while one is on its way change nothing. */
export function withShot(booth: Booth, now: number, frames: number, lead = 300): Booth {
  const { round } = booth;
  if (!round || phaseAt(round, now, frames).beat !== "ready" || round.shots.at(-1)! > now) return booth;
  return { ...booth, round: { ...round, shots: [...round.shots, now + lead] } };
}

export const roundSeconds = (frames: number) => Math.ceil((frames * CYCLE_MS) / 1000);

/** Pixels each person fills in a 1200 by 900 group photo. Matches the .of-N grids in globals.css. */
export function slotSize(people: number, seat: number): [number, number] {
  if (people === 1) return [1200, 900];
  if (people === 2 || (people === 3 && seat === 0)) return [600, 900];
  if (people <= 4 || (people === 5 && seat < 2)) return [600, 450];
  return [400, 450];
}
