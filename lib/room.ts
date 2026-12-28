import { useEffect, useRef, useSyncExternalStore } from "react";
import { framesOf, MAX_PEOPLE, newCode, type Booth, type LayoutId } from "./booth";
import { myId, mySecret } from "./me";
import { ask, wireTo } from "./wire";

// Booths live in the database (supabase/migrations/), which decides who may change what.

const BEAT_MS = 15_000; // The database frees a seat after 40 seconds without one.
const RETRY_MS = 3_000;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((run) => run());
const subscribe = (run: () => void) => {
  listeners.add(run);
  return () => void listeners.delete(run);
};

let marked: { at: number; saved: boolean } | undefined;
/** Whether this person saved is known here first, and still when the booth is over or their seat is gone. */
function mark(booth: Booth) {
  if (!booth.round || booth.round.at !== marked?.at) return booth;
  const saved = booth.round.saved.filter((id) => id !== myId());
  return { ...booth, round: { ...booth.round, saved: marked.saved ? [...saved, myId()] : saved } };
}

const shooting = ({ round, layout }: Booth) => !!round && round.shots.length < framesOf(layout);

const kept = new Map<string, Booth | null>();
const plain = (booth: Booth) => JSON.stringify({ ...booth, now: 0 });
function keep(code: string, answer: Booth | null) {
  const old = kept.get(code);
  // A booth ends after a day, but whoever is looking at their finished photos may still save them.
  const next = answer ? mark(answer) : (old?.round?.cast.some((p) => p.id === myId()) && !shooting(old) ? { ...old, people: [], hostId: "" } : null);
  // Answers can arrive out of order.
  if (next && old && (next.version < old.version || (next.version === old.version && next.now < old.now) || plain(next) === plain(old))) return;
  if (next === old) return;
  kept.set(code, next);
  changed();
}

let reachable = true;
function reach(can: boolean) {
  if (reachable === can) return;
  reachable = can;
  changed();
}

let ahead = 0; // How far the server's clock is ahead of this device's.
let quickest = Infinity;
/** The same moment on every device in the booth. */
export const now = () => Date.now() + ahead;

const mine = () => ({ p_me: myId(), p_secret: mySecret() });

/** Every call answers with the booth as it is now. */
async function talk(code: string, name: string, args: object = {}) {
  const asked = Date.now();
  try {
    const booth = await ask<Booth | null>(name, { p_code: code, ...args });
    const took = Date.now() - asked;
    if (booth) {
      const offset = Math.round(booth.now - (asked + took / 2));
      // Each is right to within half its trip. Further apart than that, and this device's clock was changed.
      if (took < quickest || Math.abs(offset - ahead) > (took + quickest) / 2 + 1) [quickest, ahead] = [took, offset];
    }
    reach(true);
    keep(code, booth);
    return booth;
  } catch (error) {
    if (!(error as { code?: string }).code) reach(false);
    throw error;
  }
}

/** Changes the booth, then has everyone else look. */
async function change(code: string, name: string, args: object = {}) {
  const wire = wireTo(code);
  const before = kept.get(code)?.version;
  try {
    const booth = await talk(code, name, { ...mine(), ...args });
    if (booth?.version !== before) wire.send("booth");
    return booth;
  } finally {
    wire.release();
  }
}

export type Seat = { name: string; mic: boolean; camera: boolean };
/** Takes a seat, keeps it, or tells the others what is on. Throws when the server can't be reached. */
export const stay = (code: string, { name, mic, camera }: Seat) => change(code, "stay", { p_name: name, p_mic: mic, p_camera: camera });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const asked = new Map<string, number>();

/** What each of these may do is up to `act` in the database. */
export async function act(code: string, what: "start" | "clear" | "tap" | "saved" | "unsaved" | "decorating" | "decorated") {
  const old = kept.get(code);
  if (old?.round && (what === "saved" || what === "unsaved")) {
    marked = { at: old.round.at, saved: what === "saved" };
    kept.set(code, mark(old));
    changed();
  }
  // The page catches up and the person can press again.
  const once = what === "start" || what === "clear" || what === "tap";
  const about = what.slice(-5) === "saved" ? "saved" : what.slice(0, 7);
  const turn = (asked.get(about) ?? 0) + 1;
  asked.set(about, turn);
  // What the person was looking at. Anything that arrives too late for it changes nothing.
  const seen = { p_what: what, p_at: old?.round?.at ?? 0, ...(what === "tap" && { p_shots: old?.round?.shots.length }) };
  for (let tries = 0; tries < (once ? 1 : 4); tries++) {
    if (tries) await pause(500 * 2 ** (tries - 1)); // The page says it is reconnecting.
    if (asked.get(about) !== turn) return; // They changed their mind since.
    try {
      return void (await change(code, "act", seen));
    } catch {}
  }
}

export function leaveBooth(code: string) {
  const wire = wireTo(code);
  wire.send("left"); // First, because a closing page may not get to say anything after the call.
  wire.release();
  change(code, "leave").catch(() => {}); // The seat frees itself soon.
}

/** Throws when the server can't be reached. */
export const boothExists = async (code: string) => (await talk(code, "read_booth")) !== null;

/** Throws when the server can't be reached, or with code P0429 when this address opened too many. */
export async function createBooth(layout: LayoutId) {
  for (;;) {
    const code = newCode();
    if (await ask<boolean>("open_booth", { p_code: code, p_layout: layout, ...mine() })) return code;
  }
}

/** Keeps the booth up to date, and keeps this person's seat while they have one. `undefined` while loading, null when there is no such booth. */
export function useBooth(code: string, seat: Seat | null): Booth | null | undefined {
  const latest = useRef(seat);
  const sync = useRef((_: "look" | "stay") => {});

  useEffect(() => {
    let over = false;
    let busy = false;
    let next: "look" | "stay" | null = null;
    const run = async (how: "look" | "stay") => {
      if (over) return;
      if (busy) return void (next = next === "stay" ? next : how);
      busy = true;
      try {
        const mySeat = latest.current;
        const booth = await (how === "stay" && mySeat ? stay(code, mySeat) : talk(code, "read_booth"));
        const inside = booth?.people.some((p) => p.id === myId());
        // Losing the connection for a while gives the seat away.
        if (how === "look" && booth && latest.current && booth.people.length < MAX_PEOPLE && !inside) next = "stay";
        // The others were never told, so tell them again.
        if (inside && booth?.round && booth.round.at === marked?.at && booth.round.saved.includes(myId()) !== marked.saved) act(code, marked.saved ? "saved" : "unsaved");
      } catch {} // Tried again below.
      busy = false;
      const then = next;
      next = null;
      if (then) run(then);
    };
    sync.current = run;
    run("stay");

    const wire = wireTo(code);
    const offs = [wire.ready(() => run("stay")), wire.on("booth", () => run("look")), wire.on("left", () => setTimeout(run, 1500, "look"))];
    let last = Date.now();
    const beat = setInterval(() => {
      if (reachable && wire.live() && Math.abs(Date.now() - last) < BEAT_MS) {
        // A line can be dead before anyone notices, and a missed photo can't be taken again.
        const booth = kept.get(code);
        if (booth && shooting(booth)) run("look");
        return;
      }
      // Without the line, nobody says when to look.
      last = Date.now();
      run("stay");
    }, RETRY_MS);
    const back = () => !document.hidden && run("stay");
    addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      over = true;
      clearInterval(beat);
      removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", back);
      offs.forEach((off) => off());
      wire.release();
    };
  }, [code]);

  useEffect(() => {
    latest.current = seat;
    if (seat) sync.current("stay");
  }, [seat?.name, seat?.mic, seat?.camera]);

  return useSyncExternalStore(subscribe, () => kept.get(code), () => undefined);
}

export const useReachable = () => useSyncExternalStore(subscribe, () => reachable, () => true);
