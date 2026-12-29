import assert from "node:assert/strict";
import { test } from "node:test";
import { develop, fitWords, LOOKS, lookOf, settle, type Item, type LookId } from "./design.ts";

const paper = { top: 20, height: 200 };
const heart: Item = { id: 1, kind: "sticker", art: "heart", x: 50, y: 50, size: 20, turn: 0 };

test("keeps decorations on the sheet and a usable size", () => {
  assert.deepEqual(settle(heart, paper), heart);
  const lost = settle({ ...heart, x: -30, y: 900, size: 500 }, paper);
  assert.deepEqual([lost.x, lost.y, lost.size], [0, 180, 80]);
  assert.equal(settle({ ...heart, kind: "text", words: "hoy", ink: "#1f1f1f", size: 1 }, paper).size, 1.5);
});

test("long text shrinks to fit, short text keeps its size", () => {
  assert.equal(fitWords(1.7, 12), 12);
  assert.equal(fitWords(45, 12), 2);
});

test("turns wrap instead of growing", () => {
  assert.equal(settle({ ...heart, turn: 190 }, paper).turn, -170);
  assert.equal(settle({ ...heart, turn: -550 }, paper).turn, 170);
});

test("filters follow their curves and keep black and white in range", () => {
  const pixel = (id: LookId, ...rgb: number[]) => {
    const data = new Uint8ClampedArray([...rgb, 255]);
    develop(data, lookOf(id)!);
    return [...data];
  };
  assert.deepEqual(pixel("silver", 0, 0, 0), [4, 4, 4, 255]);
  assert.deepEqual(pixel("silver", 255, 255, 255), [251, 251, 251, 255]);
  const [r, g, b] = pixel("silver", 200, 90, 40);
  assert.ok(r === g && g === b, "silver has no color");
  for (const { id, look } of LOOKS)
    for (const curve of look?.curves ?? []) assert.ok(curve.every((point, i) => point >= 0 && point <= 1 && (!i || point > curve[i - 1])), `${id} never turns light into dark`);
});
