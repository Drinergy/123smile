import assert from "node:assert/strict";
import { before, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { isFull, LAYOUTS, phaseAt, type Booth } from "../lib/booth.ts";
import { callAs, openDatabase, SQL } from "./database.ts";

let db: PGlite;
let call: ReturnType<typeof callAs>;
before(async () => {
  db = await openDatabase();
  call = callAs(db, "1.1.1.1");
});

let made = 0;
/** A booth opened by person 1-1, and ways to act as anyone. */
async function booth(layout = "strip") {
  const code = `AAAA${"23456789"[Math.floor(made / 8)]}${"23456789"[made++ % 8]}`;
  const as = (n: number, secret = `secret ${n}`) => ({ p_code: code, p_me: `${n}-${n}`, p_secret: secret });
  assert.equal(await call("open_booth", { ...as(1), p_layout: layout }), true);
  return {
    code,
    as,
    stay: (n: number, more = {}) => call("stay", { ...as(n), p_name: `N${n}`, p_mic: false, p_camera: false, ...more }) as Promise<Booth>,
    act: (n: number, what: string, secret?: string, seen = {}) => call("act", { ...as(n, secret), p_what: what, ...seen }) as Promise<Booth>,
    finish: () => db.query("update public.booths set shots = array_fill(0, array[case layout when 'one' then 1 when 'two' then 2 else 3 end]) where code = $1", [code]),
    leave: (n: number, secret?: string) => call("leave", as(n, secret)) as Promise<Booth>,
    read: () => call("read_booth", { p_code: code }) as Promise<Booth>,
    crash: (n: number, minutes = 1) => db.query("update public.seats set seen = now() - $3 * interval '1 minute' where code = $1 and id = $2", [code, `${n}-${n}`, minutes]),
  };
}
const ids = (b: Booth) => b.people.map((p) => p.id);

test("the public can't reach the tables or the inner functions", async () => {
  for (const sql of ["select * from public.booths", "select * from public.seats", "delete from public.notes", "select public.inside('AAAA22')", "select public.hold_booth('AAAA22')"]) {
    await assert.rejects(db.transaction(async (tx) => (await tx.exec("set local role anon"), tx.query(sql))), /permission denied/, sql);
  }
});

test("a taken code, a wrong layout and a missing booth are turned away", async () => {
  const b = await booth();
  assert.equal(await call("open_booth", { ...b.as(2), p_layout: "strip" }), false);
  await assert.rejects(call("open_booth", { ...b.as(1), p_code: "ZZZZZZ", p_layout: "x" }), /layout/);
  assert.equal(await call("read_booth", { p_code: "YYYYYY" }), null);
  assert.equal(await call("stay", { ...b.as(1), p_code: "YYYYYY", p_name: "N", p_mic: false, p_camera: false }), null);
});

test("seats four, then holds the door", async () => {
  const b = await booth();
  for (let n = 1; n <= 5; n++) await b.stay(n);
  assert.deepEqual(ids(await b.read()), ["1-1", "2-2", "3-3", "4-4"]);
  await b.leave(3);
  assert.deepEqual(ids(await b.stay(5)).at(-1), "5-5");
});

test("checking in changes nothing for the others, turning the camera on does", async () => {
  const b = await booth();
  const { version } = await b.stay(1);
  assert.equal((await b.stay(1)).version, version);
  const on = await b.stay(1, { p_camera: true });
  assert.equal(on.version, version + 1);
  assert.equal(on.people[0].camera, true);
});

test("nobody can act, leave or sit as someone else", async () => {
  const b = await booth();
  await b.stay(1);
  await b.stay(2);
  const { version } = await b.read();
  assert.equal((await b.act(1, "start", "guess")).round, null);
  await b.leave(2, "guess");
  await assert.rejects(b.stay(2, { p_secret: "guess" }), /not your seat/);
  assert.equal((await b.read()).version, version);
  // Still true once they have left, while they are in the photos.
  await b.act(1, "start");
  await b.leave(2);
  await b.stay(3);
  await assert.rejects(b.stay(2, { p_secret: "guess" }), /not your seat/);
});

test("a crashed browser loses its seat, and the booth always has a host", async () => {
  const b = await booth();
  assert.equal((await b.read()).hostId, "1-1");
  await b.stay(1);
  await b.stay(2);
  assert.equal((await b.act(2, "start")).round, null);
  await b.crash(1);
  const left = await b.read();
  assert.deepEqual([ids(left), left.hostId, left.hostName], [["2-2"], "2-2", "N2"]);
  assert.equal((await b.stay(1)).hostId, "1-1");
  await b.crash(1);
  assert.equal((await b.act(2, "start")).round?.cast.length, 1);
  assert.equal((await b.stay(1)).hostId, "2-2"); // The owner missed this set, so can't clear it...
  assert.equal((await b.leave(2)).hostId, "1-1"); // ...until nobody in it is left.
});

test("each tap starts one count, in step with the screens", async () => {
  const b = await booth("two");
  await b.stay(1);
  await b.stay(2);
  await b.act(1, "start");
  await b.stay(3);
  assert.equal((await b.act(3, "tap")).round?.shots.length, 0); // Not in the photos.
  const first = await b.act(2, "tap");
  assert.equal((await b.act(1, "tap")).round?.shots.length, 1);
  assert.equal(phaseAt(first.round!, first.now, 2).beat, "ready");
  assert.equal(phaseAt(first.round!, first.now + 1000, 2).beat, 1);
  const rewind = (ms: number) => db.query("update public.booths set shots[1] = shots[1] - $1::int where code = $2", [ms, b.code]);
  await rewind(900 + 5000);
  assert.equal((await b.act(1, "tap")).round?.shots.length, 1); // Still looking at the last one.
  await rewind(500);
  assert.equal(phaseAt((await b.read()).round!, (await b.read()).now, 2).frame, 1);
  assert.equal((await b.act(1, "tap")).round?.shots.length, 2);
  await db.query("update public.booths set shots = '{0,0}' where code = $1", [b.code]);
  assert.equal((await b.act(1, "tap")).round?.shots.length, 2);
});

test("saved and decorating are kept, and only the host clears a set", async () => {
  const b = await booth();
  await b.stay(1);
  await b.stay(2);
  await b.act(1, "start");
  assert.deepEqual((await b.act(2, "saved")).round?.saved, []); // Not all taken yet.
  await b.finish();
  await b.act(2, "saved");
  assert.deepEqual((await b.act(2, "saved")).round?.saved, ["2-2"]);
  assert.deepEqual((await b.act(2, "unsaved")).round?.saved, []);
  assert.equal((await b.act(2, "decorating")).people[1].decorating, true);
  assert.ok((await b.act(2, "clear")).round);
  const cleared = await b.act(1, "clear");
  assert.deepEqual([cleared.round, cleared.cleared, cleared.people[1].decorating], [null, true, false]);
});

test("a latecomer can't clear photos that may still be open on a locked phone", async () => {
  const b = await booth("one");
  await b.stay(1);
  await b.stay(2);
  await b.act(1, "start");
  await b.act(1, "tap");
  await b.stay(3);
  await b.act(1, "saved");
  await b.crash(1);
  await b.crash(2);
  const kept = await b.act(3, "clear");
  assert.deepEqual([kept.hostId, kept.away, !!kept.round], ["3-3", ["N2"], true]);
  await b.crash(2, 11);
  assert.equal((await b.act(3, "clear")).round, null);
});

test("notes reach only who they are for, once, from who really sent them", async () => {
  const b = await booth();
  for (const n of [1, 2, 3]) await b.stay(n);
  const send = (n: number, to: string | null, secret?: string) => call("send_note", { ...b.as(n, secret), p_to: to, p_note: { type: "hi", from: "9-9" } });
  const take = (n: number, secret?: string) => call("take_notes", b.as(n, secret));
  await send(1, null);
  await send(1, "2-2");
  await send(3, "2-2", "guess");
  await send(8, "2-2");
  assert.deepEqual(await take(2, "guess"), []);
  assert.deepEqual(await take(2), [{ type: "hi", from: "1-1" }, { type: "hi", from: "1-1" }]);
  assert.deepEqual(await take(2), []);
  assert.deepEqual(await take(3), [{ type: "hi", from: "1-1" }]);
});

test("a name is needed, and nobody can come back as someone who left", async () => {
  const b = await booth();
  for (const p_name of [null, "", "  "]) await assert.rejects(b.stay(1, { p_name }), /no name/);
  await b.stay(1);
  await b.stay(2);
  await b.leave(2);
  await b.stay(3);
  await assert.rejects(b.stay(2, { p_secret: "guess" }), /not your seat/);
  assert.equal((await b.stay(2)).people.length, 3);
});

test("whoever left can't call anyone, and broken notes go nowhere", async () => {
  const b = await booth();
  await b.stay(1);
  await b.stay(2);
  const send = (note: unknown) => call("send_note", { ...b.as(2), p_to: null, p_note: note });
  for (const broken of [{}, { type: "x" }, [1], "hi", null]) await send(JSON.stringify(broken));
  assert.deepEqual(await call("take_notes", b.as(1)), []);
  await send({ type: "hi" });
  await b.leave(2);
  assert.deepEqual(await call("take_notes", b.as(1)), []);
});

test("a crowd behind one address can keep opening booths all day, up to a limit", async () => {
  const crowd = callAs(db, "3.3.3.3");
  const open = (code: string) => crowd("open_booth", { p_code: code, p_layout: "one", p_me: "1-1", p_secret: "s" });
  await open("DDDDDD");
  const fill = (from: number, to: number) => db.query(`insert into public.booths (code, layout, owner, opener, opener_area, created_at)
    select translate('E' || lpad(to_hex(n), 5, '0'), '01abcdef', 'YZABCDEF'), 'one', '1-1', opener, opener_area, now() - interval '90 minutes'
    from public.booths, generate_series($1::int, $2::int) n where code = 'DDDDDD'`, [from, to]);
  await fill(2, 200);
  assert.equal(await open("DDDDD2"), true);
  await fill(201, 2100);
  await assert.rejects(open("DDDDD3"), /too many booths/);
  await db.query("delete from public.booths where opener = (select opener from public.booths where code = 'DDDDDD')");
});

test("booths nobody stepped into make room, others stay", async () => {
  const [empty, used] = [await booth(), await booth()];
  await used.stay(1);
  await used.leave(1);
  await db.query("update public.booths set created_at = now() - interval '1 hour' where code = any($1)", [[empty.code, used.code]]);
  await booth();
  assert.ok(await empty.read()); // Its host may still be fixing their hair.
  await db.query("update public.booths set created_at = now() - interval '3 hours' where code = any($1)", [[empty.code, used.code]]);
  await booth();
  assert.equal(await empty.read(), null);
  assert.ok(await used.read());
});

test("one person full of notes stops neither the others nor another booth", async () => {
  const [loud, quiet] = [await booth(), await booth()];
  for (const b of [loud, quiet]) for (const n of [1, 2]) await b.stay(n);
  const send = (b: typeof loud) => call("send_note", { ...b.as(1), p_to: "2-2", p_note: { type: "hi" } });
  await loud.stay(3);
  for (let i = 0; i < 31; i++) await send(loud);
  await call("send_note", { ...loud.as(3), p_to: "2-2", p_note: { type: "hi" } });
  await send(quiet);
  assert.equal(((await call("take_notes", loud.as(2))) as unknown[]).length, 31); // 30 from the loud one.
  assert.equal(((await call("take_notes", quiet.as(2))) as unknown[]).length, 1);
});

test("a booth ends after a day, and one address can't open thousands", async () => {
  const old = await booth();
  await db.query("update public.booths set created_at = now() - interval '25 hours' where code = $1", [old.code]);
  assert.equal(await old.read(), null);
  assert.equal(await old.stay(1), null);
  const greedy = callAs(db, "2.2.2.2");
  const open = (i: number) => greedy("open_booth", { p_code: `BBBB${"23456789"[i >> 3]}${"23456789"[i % 8]}`, p_layout: "one", p_me: "1-1", p_secret: "s" });
  for (let i = 0; i < 40; i++) assert.equal(await open(i), true);
  await assert.rejects(open(40), /too many booths/);
  const home = (i: number) => callAs(db, `2001:db8:0:7::${i + 1}`)("open_booth", { p_code: `CCCC${"23456789"[i >> 3]}${"23456789"[i % 8]}`, p_layout: "one", p_me: "1-1", p_secret: "s" });
  for (let i = 0; i < 40; i++) assert.equal(await home(i), true);
  await assert.rejects(home(40), /too many booths/);
  assert.equal((await db.query("select from public.booths where code = $1", [old.code])).rows.length, 0);
  await booth();
});

test("every layout the app offers opens, and takes its own number of photos", async () => {
  for (const { id, frames } of LAYOUTS) {
    const b = await booth(id);
    await b.stay(1);
    await b.act(1, "start");
    await db.query("update public.booths set shots = array_fill(0, array[$1::int]) where code = $2", [frames - 1, b.code]);
    assert.equal((await b.act(1, "tap")).round?.shots.length, frames, `${id} takes its last photo`);
    await db.query("update public.booths set shots = array_fill(0, array[$1::int]) where code = $2", [frames, b.code]);
    assert.equal((await b.act(1, "tap")).round?.shots.length, frames, `${id} takes no more`);
    assert.deepEqual((await b.act(1, "saved")).round?.saved, ["1-1"], `${id} can be saved`);
  }
});

test("running the SQL again keeps the booths", async () => {
  const b = await booth();
  await b.stay(1);
  await db.exec(SQL);
  assert.deepEqual(ids(await b.read()), ["1-1"]);
});

test("what was pressed for an earlier photo or set changes nothing", async () => {
  const b = await booth("two");
  await b.stay(1);
  const { at } = (await b.act(1, "start")).round!;
  const now = { p_at: at, p_shots: 0 };
  assert.equal((await b.act(1, "tap", undefined, { ...now, p_at: at - 1 })).round?.shots.length, 0);
  assert.equal((await b.act(1, "tap", undefined, now)).round?.shots.length, 1);
  await db.query("update public.booths set shots = '{0}' where code = $1", [b.code]);
  assert.equal((await b.act(1, "tap", undefined, now)).round?.shots.length, 1);
  await b.act(1, "clear", undefined, { p_at: at });
  await db.query("select pg_sleep(0.01)");
  await b.act(1, "start", undefined, { p_at: 0 });
  await b.finish();
  assert.deepEqual((await b.act(1, "saved", undefined, { p_at: at })).round?.saved, []);
  assert.ok((await b.act(1, "clear", undefined, { p_at: at })).round);
});

test("someone in the photos keeps their place while their phone is locked", async () => {
  const b = await booth();
  for (let n = 1; n <= 4; n++) await b.stay(n);
  await b.act(1, "start");
  await b.crash(4);
  const seen = await b.stay(5);
  assert.deepEqual([isFull(seen), ids(seen).length], [true, 3]);
  assert.equal(ids(await b.stay(4)).at(-1), "4-4");
  await b.leave(4);
  assert.equal(ids(await b.stay(5)).at(-1), "5-5");
});
