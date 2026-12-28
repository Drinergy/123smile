import { useEffect, useMemo, useSyncExternalStore } from "react";
import { newCode, type Booth } from "./booth";
import { myId } from "./me";
import { server, wireTo } from "./wire";

// With Supabase keys, booths live in its `booths` table (supabase/migrations/) and reach every device.
// Without them they live in localStorage, and sync between tabs of one browser only.

const KEEP_MS = 24 * 60 * 60 * 1000;

const key = (code: string) => `booth:${code}`;
const changes = new EventTarget();
const changed = () => changes.dispatchEvent(new Event("change"));

type Kept = { booth: Booth | null; version: number };
const kept = new Map<string, Kept>();
const keep = (code: string, next: Kept) => {
  if (next.version < (kept.get(code)?.version ?? 0)) return;
  kept.set(code, next);
  changed();
};

let ahead = 0; // How far the server's clock is ahead of this device's.
let quickest = Infinity;
/** The same moment on every device in the booth. */
export const now = () => Date.now() + ahead;
/** Time for a tap to reach every screen, so they all count together. */
export const LEAD_MS = server ? 900 : 300;

async function call<T>(name: string, args: object): Promise<T> {
  const { data, error } = await server!.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

async function read(code: string) {
  const asked = Date.now();
  const found = await call<{ booth: Booth; version: number; now: number } | null>("read_booth", { p_code: code });
  const took = Date.now() - asked;
  if (found && took < quickest) {
    quickest = took;
    ahead = Math.round(found.now - (asked + took / 2));
  }
  keep(code, found ?? { booth: null, version: 0 });
  return kept.get(code)!;
}

/** Throws when the server can't be reached. */
export async function boothExists(code: string) {
  return server ? (await read(code)).booth !== null : localStorage.getItem(key(code)) !== null;
}

/** Throws when the server can't be reached. */
export async function createBooth(layout: Booth["layout"]) {
  purge();
  for (;;) {
    const code = newCode();
    const booth: Booth = { layout, code, hostId: myId(), people: [], createdAt: Date.now() };
    if (server) {
      if (await call<boolean>("open_booth", { p_code: code, p_state: booth })) return code;
    } else if (!(await boothExists(code))) {
      localStorage.setItem(key(code), JSON.stringify(booth));
      changed();
      return code;
    }
  }
}

/** Drops this browser's booths older than a day. The server drops its own. */
export function purge() {
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith("booth:") && !(JSON.parse(localStorage.getItem(k)!).createdAt > Date.now() - KEEP_MS)) localStorage.removeItem(k);
  }
  changed();
  indexedDB.deleteDatabase("captures"); // Photos were kept here before they stayed in memory.
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function push(code: string, change: (booth: Booth) => Booth) {
  for (let tries = 0; tries < 6; tries++) {
    try {
      const { booth, version } = kept.get(code) ?? (await read(code));
      if (!booth) return;
      const next = change(booth);
      if (JSON.stringify(next) === JSON.stringify(booth)) return;
      const written = await call<number | null>("write_booth", { p_code: code, p_state: next, p_version: version });
      if (written === null) {
        await read(code); // Someone else was first. Make the change again on top of theirs.
        continue;
      }
      keep(code, { booth: next, version: written });
      const wire = wireTo(code);
      wire.send("booth", { booth: next, version: written });
      return wire.release();
    } catch {
      await pause(300 * 2 ** tries);
    }
  }
}

let writing = Promise.resolve();
export function updateBooth(code: string, change: (booth: Booth) => Booth) {
  if (server) return void (writing = writing.then(() => push(code, change)));
  const raw = localStorage.getItem(key(code));
  if (!raw) return;
  localStorage.setItem(key(code), JSON.stringify(change(JSON.parse(raw))));
  changed();
}

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  changes.addEventListener("change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    changes.removeEventListener("change", notify);
  };
};

/** undefined while loading, null when there is no such booth. */
export function useBooth(code: string): Booth | null | undefined {
  useEffect(() => {
    if (!server) return;
    let gone = false;
    const refresh = async () => {
      while (!gone) {
        try {
          return void (await read(code));
        } catch {
          await pause(3000);
        }
      }
    };
    refresh();
    const wire = wireTo(code);
    // A closed laptop or a dead phone never says it left, so one of the others frees its seat.
    const sweep = () => {
      const here = gone ? null : wire.present();
      if (here && [...here].sort()[0] === myId()) updateBooth(code, (b) => ({ ...b, people: b.people.filter((p) => here.has(p.id)) }));
    };
    const offs = [wire.on("booth", (next: Kept) => keep(code, next)), wire.ready(refresh), wire.on("gone", () => setTimeout(sweep, 5000))];
    return () => {
      gone = true;
      offs.forEach((off) => off());
      wire.release();
    };
  }, [code]);
  const raw = useSyncExternalStore(
    subscribe,
    () => (server ? kept.get(code)?.booth : localStorage.getItem(key(code))),
    () => undefined,
  );
  return useMemo(() => (typeof raw === "string" ? JSON.parse(raw) : raw), [raw]) as Booth | null | undefined;
}
