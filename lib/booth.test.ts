import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PEOPLE, newCode, parseCode, phaseAt, placeOf, slotSize, THEMES, together } from "./booth.ts";

test("reads a code from a link or typed text", () => {
  assert.equal(parseCode(" 7f3kqm "), "7F3KQM");
  assert.equal(parseCode("https://example.com/b/7F3KQM?x=1"), "7F3KQM");
  assert.equal(parseCode("example.com/b/7f3kqm/"), "7F3KQM");
  for (const end of [".", ",", ")", ", tara na"]) assert.equal(parseCode(`(https://example.com/b/7F3KQM${end}`), "7F3KQM");
  for (const bad of ["", "7F3KQ", "7F3KQMM", "OIL101", "https://example.com/create"]) assert.equal(parseCode(bad), null);
  assert.equal(parseCode(newCode())?.length, 6);
});

test("every photo waits for a tap, then counts 1, 2, 3, smile, look", () => {
  assert.deepEqual(phaseAt({ shots: [] }, 60_000, 2), { frame: 0, beat: "ready" });
  const at = 61_000;
  const beats = [-1, 0, 1000, 2000, 3000, 3499, 3500, 5499].map((ms) => phaseAt({ shots: [at] }, at + ms, 2).beat);
  assert.deepEqual(beats, ["ready", 1, 2, 3, "smile", "smile", "look", "look"]);
  assert.deepEqual(phaseAt({ shots: [at] }, 90_000, 2), { frame: 1, beat: "ready" });
  assert.deepEqual(phaseAt({ shots: [at, 90_000] }, 90_000, 2), { frame: 1, beat: 1 });
  assert.deepEqual(phaseAt({ shots: [at, 90_000] }, 95_500, 2), { frame: 1, beat: "done" });
});

test("every group fills the whole photo", () => {
  for (let n = 1; n <= MAX_PEOPLE; n++) {
    const area = Array.from({ length: n }, (_, i) => slotSize(n, i)).reduce((sum, [w, h]) => sum + w * h, 0);
    assert.equal(area, 1200 * 900, `${n} people`);
    const places = Array.from({ length: n }, (_, i) => placeOf(n, i));
    for (const a of places) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 1200 && a.y + a.h <= 900, `${n} people stay inside`);
      for (const b of places) assert.ok(a === b || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${n} people don't overlap`);
    }
  }
});

test("every frame prints something real for one to six people", () => {
  const names = ["Mara", "Jo", "Christopher John", "Zoë", "小林", "Bea"];
  for (const { id, lines } of THEMES)
    for (let n = 1; n <= names.length; n++)
      for (const line of lines({ names: names.slice(0, n), at: Date.UTC(2026, 11, 29, 12) })) {
        const words = typeof line === "string" ? line : Object.values(line)[0];
        assert.ok(words && !/undefined|NaN|Invalid/.test(words), `${id} for ${n}: ${words}`);
      }
});

test("names are listed while they fit, then counted", () => {
  assert.equal(together(["Mara"]), "Mara");
  assert.equal(together(["Mara", "Jo", "Bea"]), "Mara, Jo & Bea");
  assert.equal(together(Array(6).fill("Christopher John")), "Christopher John & 5 more");
});
