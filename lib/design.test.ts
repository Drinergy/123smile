import assert from "node:assert/strict";
import { test } from "node:test";
import { fitWords, settle, type Item } from "./design.ts";

const paper = { top: 20, height: 200 };
const heart: Item = { id: 1, kind: "sticker", art: "heart", x: 50, y: 50, size: 20, turn: 0 };

test("keeps decorations on the sheet and a usable size", () => {
  assert.deepEqual(settle(heart, paper), heart);
  const lost = settle({ ...heart, x: -30, y: 900, size: 500 }, paper);
  assert.deepEqual([lost.x, lost.y, lost.size], [0, 180, 80]);
  assert.equal(settle({ ...heart, kind: "text", words: "hoy", ink: "#1f1f1f", size: 1 }, paper).size, 5);
});

test("long text shrinks to fit, short text keeps its size", () => {
  assert.equal(fitWords("Hoy!", 12), 12);
  assert.ok(fitWords("x".repeat(40), 12) < 6);
});

test("turns wrap instead of growing", () => {
  assert.equal(settle({ ...heart, turn: 190 }, paper).turn, -170);
  assert.equal(settle({ ...heart, turn: -550 }, paper).turn, 170);
});
