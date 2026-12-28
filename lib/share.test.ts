import assert from "node:assert/strict";
import { test } from "node:test";
import { capturesOf, saveCapture } from "./captures.ts";
import { sharePrints, type Sharing } from "./share.ts";

const PHOTO = "data:image/jpeg;base64,";
let unpacked = 0;
Object.assign(globalThis, { Image: class {
  data = ""; onload = () => {}; naturalWidth = 600; naturalHeight = 900;
  set src(data: string) { this.data = data; if (data.includes("huge")) this.naturalWidth = 60_000; setTimeout(() => this.onload()); }
  decode = async () => { if (this.data.includes("huge")) unpacked++; if (this.data.includes("broken")) throw new Error("Not a picture"); };
} });
const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

/** A line, what is said on it, and a way to talk back. */
function lineTo() {
  const said: Record<string, unknown>[] = [];
  const line = { readyState: "open", bufferedAmount: 0, send: (data: string | ArrayBuffer) => void (typeof data === "string" && said.push(JSON.parse(data))) } as unknown as RTCDataChannel;
  const hear = (data: unknown) => line.onmessage!({ data: data instanceof ArrayBuffer ? data : JSON.stringify(data) } as MessageEvent);
  return { said, line, hear };
}
/** One browser with a line to "ben". */
function browser(set: () => Sharing) {
  const prints = sharePrints(set);
  const ben = lineTo();
  prints.add("ben", ben.line);
  return { ...ben, prints };
}
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const sends = (hear: (data: unknown) => void, set: string, file: string, text: string) => {
  hear({ set, file, type: "", size: text.length });
  hear(bytes(text));
};

test("asks for what it misses, and keeps it", async () => {
  const { said, hear } = browser(() => ({ id: "A-1", me: "ana", cast: ["ana", "ben"], taken: 3 }));
  hear({ set: "A-1", have: ["ben/0"] });
  assert.deepEqual(said, [{ want: "ben/0", set: "A-1" }]);
  sends(hear, "A-1", "ben/0", `${PHOTO}ben`);
  await wait();
  assert.equal(capturesOf("A-1").get("ben/0"), `${PHOTO}ben`);
});

test("a photo of the last set never lands in the new one", async () => {
  const { said, hear } = browser(() => ({ id: "B-2", me: "ana", cast: ["ana", "ben"], taken: 3 }));
  hear({ set: "B-1", have: ["ben/0"] });
  sends(hear, "B-1", "ben/0", `${PHOTO}old`);
  await wait();
  assert.deepEqual(said, []);
  assert.equal(capturesOf("B-2").size, 0);
  hear({ set: "B-2", have: ["ben/0"] });
  assert.deepEqual(said, [{ want: "ben/0", set: "B-2" }]);
});

test("only people in the photos get them, and nothing they didn't ask for is kept", async () => {
  let cast = ["ana"];
  const { said, hear } = browser(() => ({ id: "C-1", me: "ana", cast, taken: 3 }));
  saveCapture("C-1", "ana/0", `${PHOTO}ana`);
  hear({ set: "C-1", want: "ana/0" });
  hear({ set: "C-1", ask: true });
  await wait();
  assert.deepEqual(said, []);
  cast = ["ana", "ben"];
  sends(hear, "C-1", "ana/0", `${PHOTO}fake`);
  sends(hear, "C-1", "ana/1", `${PHOTO}fake`);
  await wait();
  assert.deepEqual([...capturesOf("C-1")], [["ana/0", `${PHOTO}ana`]]);
});

test("a broken photo is dropped, so it can't spoil the print", async () => {
  const { hear } = browser(() => ({ id: "D-1", me: "ana", cast: ["ana", "ben"], taken: 3 }));
  hear({ set: "D-1", have: ["ben/0"] });
  sends(hear, "D-1", "ben/0", `${PHOTO}broken`);
  await wait();
  assert.equal(capturesOf("D-1").size, 0);
});

test("nobody can pass off a photo as someone else's while they are here, but can fill in once they left", () => {
  const { said, hear, prints } = browser(() => ({ id: "E-1", me: "ana", cast: ["ana", "ben", "cy"], taken: 3 }));
  hear({ set: "E-1", have: ["cy/1", "ben/9"] }); // Before cy's line is up.
  const cy = lineTo();
  prints.add("cy", cy.line);
  hear({ set: "E-1", have: ["cy/0"] });
  assert.deepEqual(said, [{ want: "cy/1", set: "E-1" }]);
  cy.hear({ set: "E-1", have: ["cy/1"] });
  assert.deepEqual(cy.said, [{ want: "cy/1", set: "E-1" }]);
  prints.remove("cy");
  assert.deepEqual(said.at(-1), { ask: true, set: "E-1" });
  hear({ set: "E-1", have: ["cy/0"] });
  assert.deepEqual(said.at(-1), { want: "cy/0", set: "E-1" });
});

test("a picture too big for the print is dropped before it is unpacked", async () => {
  const { hear } = browser(() => ({ id: "F-1", me: "ana", cast: ["ana", "ben"], taken: 3 }));
  hear({ set: "F-1", have: ["ben/0"] });
  sends(hear, "F-1", "ben/0", `${PHOTO}huge`);
  await wait();
  assert.equal(capturesOf("F-1").size, 0);
  assert.equal(unpacked, 0);
});

test("nobody can send you your own photo, or one not taken yet, but a reload gets yours back", async () => {
  let taken = 0;
  const here = browser(() => ({ id: "G-1", me: "ana", cast: ["ana", "ben"], taken }));
  here.hear({ set: "G-1", have: ["ana/0", "ben/0"] });
  assert.deepEqual(here.said, []);
  taken = 1;
  here.prints.refresh();
  here.said.length = 0;
  here.hear({ set: "G-1", have: ["ana/0", "ben/0", "ben/1"] });
  assert.deepEqual(here.said, [{ want: "ben/0", set: "G-1" }]);

  const reloaded = browser(() => ({ id: "G-1", me: "ana", cast: ["ana", "ben"], taken: 1 }));
  reloaded.hear({ set: "G-1", have: ["ana/0", "ana/1"] });
  assert.deepEqual(reloaded.said, [{ want: "ana/0", set: "G-1" }]);
  saveCapture("G-1", "ana/0", `${PHOTO}real`); // Taken while the other was on its way.
  sends(reloaded.hear, "G-1", "ana/0", `${PHOTO}fake`);
  await wait();
  assert.equal(capturesOf("G-1").get("ana/0"), `${PHOTO}real`);
});

test("a file whose name isn't text is refused, or every later save would fail", async () => {
  const { hear } = browser(() => ({ id: "H-1", me: "ana", cast: ["ana", "ben"], taken: 3 }));
  hear({ set: "H-1", have: ["ben/0"] });
  hear({ set: "H-1", file: ["ben/0"], type: "", size: PHOTO.length });
  hear(bytes(PHOTO));
  await wait();
  assert.equal(capturesOf("H-1").size, 0);
});
