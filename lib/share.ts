import { capturesOf, saveCapture } from "./captures.ts";

/** The set being taken, and who is in it. Only they get its photos and clips. */
export type Sharing = { id: string; cast: string[] } | null;
type Note = { set?: string } & ({ have: string[] } | { ask: true } | { want: string } | { file: string; type: string; size: number });

const CHUNK = 16 * 1024; // Every browser can send this much in one message.
const FULL = 1024 * 1024;
const MAX_SIZE = 40 * 1024 * 1024;
const KEY = /^[\w-]+\/(clip)?\d$/;
const PHOTO = "data:image/jpeg;base64,";

/** Spares stay here: they are only what this browser saw. */
const originals = (round: string) => [...capturesOf(round).keys()].filter((key) => !key.startsWith("spare/"));

/**
 * Hands photos and clips straight from browser to browser, so they never touch a server.
 * Everyone says what they have and asks for what they miss, so whoever left can be filled in by anyone who got theirs.
 */
export function sharePrints(sharing: () => Sharing) {
  const lines = new Map<string, RTCDataChannel>();
  const coming = new Map<string, string>(); // Which capture is on its way, and from whom.

  const tell = (to: string, note: Note) => lines.get(to)?.readyState === "open" && lines.get(to)!.send(JSON.stringify({ ...note, set: sharing()?.id }));
  const allowed = (id: string) => sharing()?.cast.includes(id);

  const offer = (to: string) => {
    const set = sharing();
    if (set && allowed(to)) tell(to, { have: originals(set.id) });
  };
  const offerAll = () => lines.forEach((_, to) => offer(to));
  const askAll = () => lines.forEach((_, to) => tell(to, { ask: true }));
  /** For when the set or who is inside changes. */
  const refresh = () => {
    offerAll();
    askAll();
  };

  async function deliver(line: RTCDataChannel, round: string, key: string) {
    const data = capturesOf(round).get(key);
    if (data === undefined) return;
    const blob = new Blob([data], { type: typeof data === "string" ? "" : data.type });
    line.send(JSON.stringify({ set: round, file: key, type: blob.type, size: blob.size } satisfies Note));
    for (let at = 0; at < blob.size; at += CHUNK) {
      if (line.bufferedAmount > FULL) await new Promise<void>((go) => { line.onbufferedamountlow = line.onclose = () => go(); });
      line.send(await blob.slice(at, at + CHUNK).arrayBuffer()); // Throws once closed, which ends the delivery.
    }
  }

  function add(from: string, line: RTCDataChannel) {
    lines.set(from, line);
    line.binaryType = "arraybuffer";
    line.bufferedAmountLowThreshold = FULL / 4;
    let sending = Promise.resolve();
    let file: { round: string; key: string; type: string; size: number; got: number; parts: ArrayBuffer[] } | undefined;

    const finish = async ({ round, key, type, parts }: NonNullable<typeof file>) => {
      const blob = new Blob(parts, { type });
      const data = key.includes("/clip") ? blob : await blob.text();
      coming.delete(`${round}/${key}`);
      // The set may have been cleared while this was on its way.
      if (sharing()?.id === round && (typeof data !== "string" || data.startsWith(PHOTO))) saveCapture(round, key, data);
    };

    line.onopen = () => offer(from);
    line.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      const set = sharing();
      if (typeof data !== "string") {
        if (!file) return;
        file.parts.push(data);
        file.got += data.byteLength;
        if (file.got < file.size) return;
        const whole = file;
        file = undefined;
        if (whole.got === whole.size) finish(whole).catch(() => {});
        else coming.delete(`${whole.round}/${whole.key}`);
        return;
      }
      if (!set || !allowed(from)) return;
      const note: Note = JSON.parse(data);
      if (note.set !== set.id) return; // One of them hasn't heard of the new set yet. They ask again when they do.
      if ("ask" in note) offer(from);
      else if ("have" in note) {
        const mine = new Set(originals(set.id));
        for (const key of note.have) {
          const whole = `${set.id}/${key}`;
          if (!KEY.test(key) || !set.cast.includes(key.split("/")[0]) || mine.has(key) || coming.has(whole)) continue;
          coming.set(whole, from);
          tell(from, { want: key });
        }
      } else if ("want" in note) sending = sending.then(() => deliver(line, set.id, note.want)).catch(() => {});
      else if (coming.get(`${set.id}/${note.file}`) === from && note.size > 0 && note.size < MAX_SIZE) {
        file = { round: set.id, key: note.file, type: note.type, size: note.size, got: 0, parts: [] };
      }
    };
  }

  function remove(id: string) {
    lines.delete(id);
    let missing = false;
    for (const [key, from] of coming) if (from === id) missing = coming.delete(key);
    if (missing) askAll(); // Someone else may have it by now.
  }

  return { add, remove, offerAll, refresh };
}
