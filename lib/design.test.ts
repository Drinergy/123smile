import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUTS, paperOf, THEMES } from "./booth.ts";
import { carry, fitWords, LOOKS, settle, type Item } from "./design.ts";
import { remake } from "./looks.ts";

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

test("a sticker stays on the same spot of the same photo in every frame", () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  for (const { id: layout } of LAYOUTS) {
    const from = paperOf("studio", layout);
    from.photos.forEach((photo, n) => {
      const nose: Item = { ...heart, x: photo.x + photo.w * 0.3, y: photo.y - from.top + photo.w * 0.2 };
      for (const { id } of THEMES) {
        const to = paperOf(id, layout);
        const moved = carry(nose, from, to);
        near(moved.x, to.photos[n].x + to.photos[n].w * 0.3);
        near(moved.y + to.top, to.photos[n].y + to.photos[n].w * 0.2);
        near(moved.size / to.photos[n].w, nose.size / photo.w);
        near(carry(moved, to, from).y, nose.y);
      }
    });
  }
});

test("every filter remakes the photo the same way each time and keeps faces apart from the wall", () => {
  const [w, h] = [96, 72];
  const face = (i: number) => Math.hypot((i % w) - 48, Math.floor(i / w) - 36) < 18;
  const photo = () => Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : face(i >> 2) ? [214, 168, 140][i % 4] : [60, 66, 84][i % 4]));
  const light = (data: Uint8ClampedArray, of: (i: number) => boolean) => {
    const spots = Array.from({ length: w * h }, (_, i) => i).filter(of);
    return spots.reduce((sum, i) => sum + data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2], 0) / spots.length / 3;
  };
  for (const { id } of LOOKS) {
    if (id === "plain") continue;
    const [once, twice] = [photo(), photo()];
    remake(once, w, h, id, 0);
    remake(twice, w, h, id, 0);
    assert.deepEqual(once, twice, `${id} is the same in the saved file`);
    assert.ok(light(once, face) > light(once, (i) => !face(i)) + 25, `${id} keeps a face brighter than a dark wall`);
    assert.ok(once.every((v, i) => i % 4 !== 3 || v === 255), `${id} stays solid`);
  }
});
