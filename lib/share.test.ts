import assert from "node:assert/strict";
import { test } from "node:test";
import { capturesOf, saveCapture } from "./captures.ts";
import { sharePrints, type Sharing } from "./share.ts";

const PHOTO = "data:image/jpeg;base64,";
const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

/** One browser with a line to "ben", and what it says on it. */
function browser(set: () => Sharing) {
  const said: Record<string, unknown>[] = [];
  const line = { readyState: "open", bufferedAmount: 0, send: (data: string | ArrayBuffer) => void (typeof data === "string" && said.push(JSON.parse(data))) } as unknown as RTCDataChannel;
  const prints = sharePrints(set);
  prints.add("ben", line);
  const hear = (data: unknown) => line.onmessage!({ data: data instanceof ArrayBuffer ? data : JSON.stringify(data) } as MessageEvent);
  return { said, hear, prints };
}
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const sends = (hear: (data: unknown) => void, set: string, file: string, text: string) => {
  hear({ set, file, type: "", size: text.length });
  hear(bytes(text));
};

test("asks for what it misses, and keeps it", async () => {
  const { said, hear } = browser(() => ({ id: "A-1", cast: ["ana", "ben"] }));
  hear({ set: "A-1", have: ["ben/0"] });
  assert.deepEqual(said, [{ want: "ben/0", set: "A-1" }]);
  sends(hear, "A-1", "ben/0", `${PHOTO}ben`);
  await wait();
  assert.equal(capturesOf("A-1").get("ben/0"), `${PHOTO}ben`);
});

test("a photo of the last set never lands in the new one", async () => {
  const { said, hear } = browser(() => ({ id: "B-2", cast: ["ana", "ben"] }));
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
  const { said, hear } = browser(() => ({ id: "C-1", cast }));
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
