import assert from "node:assert/strict";
import { test } from "node:test";
import { capturesOf, saveCapture } from "./captures.ts";
import { sharePrints, type Sharing } from "./share.ts";

const PHOTO = "data:image/jpeg;base64,";
Object.assign(globalThis, { Image: class { src = ""; naturalWidth = 600; naturalHeight = 900; decode = async () => { if (this.src.includes("broken")) throw new Error("Not a picture"); }; } });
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
  const { said, hear } = browser(() => ({ id: "A-1", cast: ["ana", "ben"], frames: 3 }));
  hear({ set: "A-1", have: ["ben/0"] });
  assert.deepEqual(said, [{ want: "ben/0", set: "A-1" }]);
  sends(hear, "A-1", "ben/0", `${PHOTO}ben`);
  await wait();
  assert.equal(capturesOf("A-1").get("ben/0"), `${PHOTO}ben`);
});

test("a photo of the last set never lands in the new one", async () => {
  const { said, hear } = browser(() => ({ id: "B-2", cast: ["ana", "ben"], frames: 3 }));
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
  const { said, hear } = browser(() => ({ id: "C-1", cast, frames: 3 }));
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
  const { hear } = browser(() => ({ id: "D-1", cast: ["ana", "ben"], frames: 3 }));
  hear({ set: "D-1", have: ["ben/0"] });
  sends(hear, "D-1", "ben/0", `${PHOTO}broken`);
  await wait();
  assert.equal(capturesOf("D-1").size, 0);
});

test("nobody can pass off a photo as someone else's while they are here, but can fill in once they left", () => {
  const { said, hear, prints } = browser(() => ({ id: "E-1", cast: ["ana", "ben", "cy"], frames: 3 }));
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
