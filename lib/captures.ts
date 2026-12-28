import { useSyncExternalStore } from "react";

// Photos and clips are only ever in this page's memory, so closing the tab, the booth or the browser erases them.
// lib/share.ts passes them between the browsers in a booth, which also brings them back after a reload.

export type Captures = ReadonlyMap<string, string | Blob>;

const NONE: Captures = new Map();
const kept = new Map<string, Captures>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((run) => run());

/** One photo, and one clip of posing for it, per frame. */
export const captureKey = (person: string, frame: number) => `${person}/${frame}`;
export const clipKey = (person: string, frame: number) => `${person}/clip${frame}`;
/** What this browser saw of someone else, for when their own photo or clip never arrives. */
export const spareKey = (key: string) => `spare/${key}`;

export const capturesOf = (round: string) => kept.get(round) ?? NONE;

export function saveCapture(round: string, key: string, data: string | Blob) {
  kept.set(round, new Map(capturesOf(round)).set(key, data));
  changed();
}

/** Erases every set but this one. */
export function forgetExcept(round?: string) {
  for (const old of kept.keys()) if (old !== round) kept.delete(old);
  changed();
}

export function onCapture(run: () => void) {
  listeners.add(run);
  return () => void listeners.delete(run);
}

/** Everyone's photos and clips for one round, updated as they arrive. */
export const useCaptures = (round: string) => useSyncExternalStore(onCapture, () => capturesOf(round), () => NONE);

/** Nothing of the photos outlives the page but this: which set it had. */
export const rememberTaken = (round: string) => sessionStorage.setItem("taken", round);
/** A reload lost them. They may still come back from the others. */
export const lostToReload = (round: string, captures: Captures) => !captures.size && sessionStorage.getItem("taken") === round;
