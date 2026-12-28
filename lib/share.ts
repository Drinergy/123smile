import { capturesOf, saveCapture } from "./captures.ts";

/** The set being taken, who is in it, and how many photos have been started. Only they get its photos and clips. */
export type Sharing = { id: string; me: string; cast: string[]; taken: number } | null;
type Note = { set?: string } & ({ have: string[] } | { ask: true } | { want: string } | { file: string; type: string; size: number });

const CHUNK = 16 * 1024; // Every browser can send this much in one message.
const FULL = 1024 * 1024;
const MAX_CLIP = 40 * 1024 * 1024;
const MAX_PHOTO = 2 * 1024 * 1024;
const KEY = /^([\w-]+)\/(?:clip)?(\d)$/;
const PHOTO = "data:image/jpeg;base64,";

/** Anyone in the booth can run a changed page, and one bad picture would spoil the whole print. */
async function isPhoto(data: string) {
  if (!data.startsWith(PHOTO)) return false;
  const image = new Image();
  const loaded = new Promise((resolve, reject) => ((image.onload = resolve), (image.onerror = reject)));
  image.src = data;
  await loaded; // Gives the size before the pixels are unpacked, and a small file can unpack to gigabytes.
  if (image.naturalWidth > 1200 || image.naturalHeight > 900) return false; // What a photo alone in the frame measures.
  await image.decode();
  return true;
}

/** Spares stay here: they are only what this browser saw. */
const originals = (round: string) => [...capturesOf(round).keys()].filter((key) => !key.startsWith("spare/"));

/**
 * Hands photos and clips straight from browser to browser, so they never touch a server.
 * Everyone says what they have and asks for what they miss, so whoever left can be filled in by anyone who got theirs.
 */
export function sharePrints(sharing: () => Sharing) {
  const lines = new Map<string, RTCDataChannel>();
  const coming = new Map<string, string>(); // Which capture is on its way, and from whom.

  let first = { id: "", taken: 0 };
  /** How many photos the set already had when this page first saw it. Only those can be ours without being here, after a reload. */
  const before = () => {
    const set = sharing();
    if (set && first.id !== set.id) first = { id: set.id, taken: set.taken };
    return first.taken;
  };
  before();

  const tell = (to: string, note: Note) => lines.get(to)?.readyState === "open" && lines.get(to)!.send(JSON.stringify({ ...note, set: sharing()?.id }));
  const allowed = (id: string) => sharing()?.cast.includes(id);

  const offer = (to: string) => {
    const set = sharing();
    if (set && allowed(to)) tell(to, { have: originals(set.id) });
  };
  const offerAll = () => lines.forEach((_, to) => offer(to));
  const askAll = () => lines.forEach((_, to) => tell(to, { ask: true }));
  /** For when the set, its photos or who is inside changes. */
  const refresh = () => {
    before();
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
      const good = typeof data !== "string" || (await isPhoto(data).catch(() => false));
      if (coming.get(`${round}/${key}`) !== from) return; // Its owner is sending the real one.
      coming.delete(`${round}/${key}`);
      // The set may have been cleared while this was on its way.
      if (good && sharing()?.id === round && !capturesOf(round).has(key)) saveCapture(round, key, data);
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
          const [, owner, frame] = KEY.exec(key) ?? [];
          if (!owner || !set.cast.includes(owner) || +frame >= (owner === set.me ? before() : set.taken) || mine.has(key) || coming.get(whole) === from) continue;
          // From the owner when they are here, so nobody can pass off a fake as theirs.
          // shortcut: for someone who isn't, or our own after a reload, the first to offer is believed, sign the photos if that is ever abused
          if (owner !== from && (coming.has(whole) || lines.get(owner)?.readyState === "open")) continue;
          coming.set(whole, from);
          tell(from, { want: key });
        }
      } else if ("want" in note) sending = sending.then(() => deliver(line, set.id, note.want)).catch(() => {});
      else if (typeof note.file === "string" && coming.get(`${set.id}/${note.file}`) === from && note.size > 0 && note.size < (note.file.includes("/clip") ? MAX_CLIP : MAX_PHOTO)) {
        file = { round: set.id, key: note.file, type: note.type, size: note.size, got: 0, parts: [] };
      }
    };
  }

  function remove(id: string) {
    lines.delete(id);
    for (const [key, from] of coming) if (from === id) coming.delete(key);
    askAll(); // The others may have what this person never sent.
  }

  return { add, remove, offerAll, refresh };
}
