import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PEOPLE, newCode, parseCode, phaseAt, slotSize, withPerson, withReturning, withRound, withSaved, withShot, withoutPerson, withoutRound, type Booth } from "./booth.ts";

const booth: Booth = { code: "7F3KQM", hostId: "p0", layout: "strip", people: [], createdAt: 0 };

test("reads a code from a link or typed text", () => {
  assert.equal(parseCode(" 7f3kqm "), "7F3KQM");
  assert.equal(parseCode("https://example.com/b/7F3KQM?x=1"), "7F3KQM");
  assert.equal(parseCode("example.com/b/7f3kqm/"), "7F3KQM");
  for (const bad of ["", "7F3KQ", "7F3KQMM", "OIL101", "https://example.com/create"]) assert.equal(parseCode(bad), null);
  assert.equal(parseCode(newCode())?.length, 6);
});

test("stops at the limit but lets people already inside update", () => {
  let b = booth;
  for (let i = 0; i <= MAX_PEOPLE; i++) b = withPerson(b, { id: `p${i}`, name: `N${i}` });
  assert.equal(b.people.length, MAX_PEOPLE);
  assert.equal(b.hostName, "N0");
  b = withPerson(b, { id: "p1", name: "New" });
  assert.equal(b.people.length, MAX_PEOPLE);
  assert.equal(b.people[1].name, "New");
  b = withPerson(withoutPerson(b, "p1"), { id: "p9", name: "Late" });
  assert.equal(b.people.at(-1)?.name, "Late");
});

test("every photo waits for a tap, then counts 1, 2, 3, smile, look", () => {
  const start = withRound(booth, 0);
  assert.deepEqual(phaseAt(start.round!, 60_000, 2), { frame: 0, beat: "ready" });

  const first = withShot(start, 60_000, 2).round!;
  const at = first.shots[0];
  const beats = [-1, 0, 1000, 2000, 3000, 3499, 3500, 5499].map((ms) => phaseAt(first, at + ms, 2).beat);
  assert.deepEqual(beats, ["ready", 1, 2, 3, "smile", "smile", "look", "look"]);
  assert.deepEqual(phaseAt(first, 90_000, 2), { frame: 1, beat: "ready" });

  const second = withShot({ ...start, round: first }, 90_000, 2).round!;
  assert.deepEqual(phaseAt(second, second.shots[1], 2), { frame: 1, beat: 1 });
  assert.deepEqual(phaseAt(second, second.shots[1] + 5500, 2), { frame: 1, beat: "done" });
});

test("extra taps change nothing", () => {
  const once = withShot(withRound(booth, 0), 1000, 1);
  for (const now of [1001, 1500, 5000, 60_000]) assert.equal(withShot(once, now, 1), once);
});

test("a round keeps everyone's place when someone leaves", () => {
  const two = withPerson(withPerson(booth, { id: "p0", name: "A", mic: true }), { id: "p1", name: "B" });
  const left = withoutPerson(withRound(two, 0), "p0");
  assert.deepEqual(left.round?.cast, [{ id: "p0", name: "A" }, { id: "p1", name: "B" }]);
});

test("a reload brings back people in the photos, and nobody else", () => {
  const left = withoutPerson(withRound(withPerson(booth, { id: "p0", name: "A" }), 0), "p0");
  assert.deepEqual(withReturning(left, "p0").people, [{ id: "p0", name: "A" }]);
  assert.equal(withReturning(left, "p9"), left);
  assert.equal(withReturning(booth, "p0"), booth);
  let full = left;
  for (let i = 1; i <= MAX_PEOPLE; i++) full = withPerson(full, { id: `p${i}`, name: `N${i}` });
  assert.equal(withReturning(full, "p0").people.length, MAX_PEOPLE);
});

test("who saved is kept with the set, and goes with it", () => {
  const saved = withSaved(withSaved(withRound(booth, 0), "p0", true), "p0", true);
  assert.deepEqual(saved.round?.saved, ["p0"]);
  assert.deepEqual(withSaved(saved, "p0", false).round?.saved, []);
  assert.equal(withRound(withoutRound(saved), 1).round?.saved, undefined);
  assert.equal(withSaved(booth, "p0", true), booth);
});

test("every group fills the whole photo", () => {
  for (let n = 1; n <= MAX_PEOPLE; n++) {
    const area = Array.from({ length: n }, (_, i) => slotSize(n, i)).reduce((sum, [w, h]) => sum + w * h, 0);
    assert.equal(area, 1200 * 900, `${n} people`);
  }
});
