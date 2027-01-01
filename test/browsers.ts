// Real Chrome windows in one booth, against the stand-in server. Run `npm run test:browsers`.
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { after, before, describe, test, type TestContext } from "node:test";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

const SITE = "http://localhost:3100";
const running: ChildProcess[] = [];

const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test" };
const run = (args: string[]) => spawn(process.execPath, args, { env, stdio: ["ignore", "inherit", "inherit"] });
const next = "node_modules/next/dist/bin/next";
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

before(async () => {
  if (!process.env.BUILT) assert.equal(await new Promise((done) => run([next, "build"]).on("exit", done)), 0, "build");
  running.push(run(["test/standin.ts"]), run([next, "start", "-p", "3100"]));
  for (const url of [SITE, "http://localhost:54321/back/-"]) for (let i = 0; i < 100 && !(await fetch(url).catch(() => null)); i++) await pause(100);
});
after(() => running.forEach((child) => child.kill()));

const browsers = new WeakMap<TestContext, Promise<Browser>>();
/** Each test has its own Chrome. Several booths counting in the same one starve each other of video. */
function chrome(t: TestContext) {
  if (!browsers.has(t)) {
    const opened = puppeteer.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--mute-audio", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"] });
    browsers.set(t, opened);
    t.after(async () => (await opened).close());
  }
  return browsers.get(t)!;
}

/** A separate person: their own storage, and a camera that shows one flat color. */
async function person(t: TestContext, color: string, prepare?: string | (() => void)) {
  const context = await (await chrome(t)).createBrowserContext();
  const page = await context.newPage();
  await page.evaluateOnNewDocument(() => {
    const RealAudio = window.Audio;
    const sounds: HTMLAudioElement[] = [];
    window.Audio = class extends RealAudio { constructor() { super(); sounds.push(this); } };
    const heard = (sound: HTMLAudioElement) => !sound.paused && !sound.muted && (sound.srcObject as MediaStream | null)?.getAudioTracks().some((track) => track.readyState === "live" && !track.muted);
    Object.assign(window, { voices: () => sounds.filter(heard).length });
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push((error as Error).message));
  page.on("dialog", (dialog) => void dialog.accept());
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument((color) => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await real(wanted);
      if (!wanted?.video) return stream;
      const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
      const ctx = canvas.getContext("2d")!;
      let n = 0;
      setInterval(() => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = "#fff";
        ctx.fillRect(n++ % 200, 0, 20, 20);
      }, 33);
      return new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...stream.getAudioTracks()]);
    };
  }, color);
  if (prepare) await page.evaluateOnNewDocument(prepare as () => void);
  return Object.assign(page, { errors });
}

const shows = (page: Page, text: string, timeout = 20_000) => page.waitForFunction((text) => document.body.innerText.toLowerCase().includes(text.toLowerCase()), { timeout, polling: 50 }, text).catch(() => assert.fail(`never showed "${text}"`));
const press = async (page: Page, label: string) => {
  const button = await page.waitForFunction((label) => [...document.querySelectorAll<HTMLElement>("button, a")].find((el) => el.innerText.trim().startsWith(label) && !(el as HTMLButtonElement).disabled && (!document.querySelector("dialog[open]") || el.closest("dialog"))), { timeout: 20_000, polling: 50 }, label).catch(() => assert.fail(`no "${label}" button`));
  await (button.asElement() as unknown as { evaluate: (run: (el: HTMLElement) => void) => Promise<void> }).evaluate((el) => el.click());
};
async function stepIn(page: Page, url: string, name: string, camera = true) {
  await page.goto(url);
  await page.waitForSelector("#name", { timeout: 20_000 });
  if (camera) {
    await press(page, "Turn on camera");
    await page.waitForSelector("video");
  }
  await page.type("#name", name);
  await press(page, "Step inside");
  await page.waitForSelector(".waiting", { timeout: 20_000 });
}
async function openBooth(page: Page, name: string, layout = "strip", camera = true) {
  await page.goto(`${SITE}/create`);
  await page.click(`input[value="${layout}"]`);
  await press(page, "Open the booth");
  await page.waitForFunction(() => location.pathname.startsWith("/b/"));
  await stepIn(page, page.url(), name, camera);
  return page.url();
}
/** The middle of every live video on the page, as red, green or blue. Waits for `want`. */
const live = (page: Page, where: string, want: number, timeout = 20_000) =>
  page.waitForFunction((where, want) => {
    const colors = [...document.querySelectorAll<HTMLVideoElement>(`${where} video`)].map((video) => {
      const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d")!;
      if (video.videoWidth) ctx.drawImage(video, video.videoWidth / 2, video.videoHeight / 2, 1, 1, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return Math.max(r, g, b) < 60 ? "" : r > g && r > b ? "r" : g > b ? "g" : "b";
    });
    return new Set(colors.filter(Boolean)).size === want;
  }, { timeout, polling: 100 }, where, want).catch(() => assert.fail(`${want} people were never live in ${where}`));
const ready = '.starter[aria-disabled="false"]';
const tap = (page: Page) => page.waitForSelector(ready, { timeout: 20_000 }).then(() => page.evaluate((ready) => document.querySelector<HTMLElement>(ready)!.click(), ready));
const photos = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".reveal-sheet .half img")].map((img) => `${img.alt} ${img.src}`));
const until = async <T>(get: () => Promise<T>, good: (value: T) => boolean, message: string, ms = 15_000) => {
  let value = await get();
  for (const end = Date.now() + ms; !good(value) && Date.now() < end; value = await get()) await pause(150);
  assert.ok(good(value), `${message}: ${JSON.stringify(value)?.slice(0, 200)}`);
  return value;
};
/** The colors in the finished video where each `part` of the print is, `across` its width, as red, green or blue. */
async function filmed(page: Page, part: string, across: number[]) {
  await page.waitForFunction(() => document.querySelector<HTMLVideoElement>(".film video")!.currentTime > 0.5, { timeout: 20_000 });
  return page.evaluate((part, across) => {
    const video = document.querySelector<HTMLVideoElement>(".film video")!;
    const ctx = Object.assign(document.createElement("canvas"), { width: video.videoWidth, height: video.videoHeight }).getContext("2d")!;
    ctx.drawImage(video, 0, 0);
    const sheet = document.querySelector<HTMLElement>(".reveal-sheet .sheet")!;
    const scale = video.videoWidth / sheet.offsetWidth;
    return [...sheet.querySelectorAll<HTMLElement>(part)].map((place) => {
      let [x, y] = [0, 0];
      for (let el = place; el !== sheet; el = el.offsetParent as HTMLElement) [x, y] = [x + el.offsetLeft, y + el.offsetTop];
      return across.map((share) => {
        const [r, g, b] = ctx.getImageData((x + place.offsetWidth * share) * scale, (y + place.offsetHeight / 2) * scale, 1, 1).data;
        return r > g && r > b ? "r" : g > b ? "g" : "b";
      }).join("");
    });
  }, part, across);
}
/** How many other people this page is playing the voice of. */
const voices = (page: Page) => page.evaluate(() => (window as unknown as { voices: () => number }).voices());
const seats = (page: Page) => page.$$eval(".seat:not(.empty)", (all) => all.length);
/** Closes the browser on this page and opens the link again. Phones hide a page before they close it. */
async function reopen(page: Page, url: string) {
  const next = await page.browserContext().newPage();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.close();
  await next.goto(url);
  return next;
}
/** Breaks the page as the editor opens, then steps back in. In one go, or a redraw in between breaks it first. */
async function hiccup(page: Page) {
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((el) => el.innerText.trim() === "Decorate your photos");
    if (!button || document.querySelector("dialog[open]")) return false;
    const real = Intl.ListFormat;
    const swap = (to: unknown) => void Object.assign(Intl, { ListFormat: to });
    swap(class { constructor() { throw new Error("made to fail"); } });
    Object.assign(window, { heal: () => swap(real) });
    button.click();
    return true;
  }, { timeout: 20_000 });
  await shows(page, "The booth hiccuped.");
  await page.evaluate(() => (window as unknown as { heal: () => void }).heal());
  await press(page, "Step back in");
}
const canStart = (page: Page) => page.evaluate(() => [...document.querySelectorAll("button")].some((button) => button.innerText.startsWith("Start")));

describe("booth", { concurrency: 3 }, () => {
  test("three people take the same photos at the same moment", async (t) => {
    const [mara, jo, lola] = await Promise.all(["#c22", "#2a2", "#22c"].map((color) => person(t, color)));
    const all = [mara, jo, lola];
    const url = await openBooth(mara, "Mara");
    await stepIn(jo, url, "Jo");
    await stepIn(lola, url, "Lola");
    for (const page of all) await live(page, ".people", 3);
    await press(mara, "Start with 3");
    for (const page of all) await live(page, ".viewfinder", 3);
    for (const page of all) {
      await Promise.all(all.map((other) => other.waitForSelector(ready, { timeout: 20_000 })));
      const counts = all.map((other) => other.waitForFunction(() => document.querySelector(".beat")?.textContent === "1" && Date.now(), { timeout: 10_000, polling: 5 }).then((at) => at.jsonValue() as Promise<number>));
      await tap(page);
      const at = await Promise.all(counts);
      assert.ok(Math.max(...at) - Math.min(...at) < 200, `counts started ${Math.max(...at) - Math.min(...at)} ms apart`);
    }
    for (const page of all) await page.waitForSelector(".film", { timeout: 60_000 });
    const first = await until(() => photos(mara), (list) => list.length === 9, "nine photos");
    for (const page of [jo, lola]) await until(() => photos(page), (list) => JSON.stringify(list) === JSON.stringify(first), "the same nine photos");
    await mara.waitForSelector(".film video", { timeout: 60_000 });
    assert.deepEqual(await filmed(mara, ".half", [0.5]), ["r", "g", "b", "r", "g", "b", "r", "g", "b"], "everyone moves in their own place");

    assert.deepEqual(await jo.evaluate(async () => [localStorage.length, (await indexedDB.databases()).length]), [0, 0]);
    await jo.mouse.click(5, 5);
    await jo.reload();
    await until(() => photos(jo), (list) => JSON.stringify(list) === JSON.stringify(first), "a reload gets the photos back from the others");

    await press(lola, "Save photos and video");
    await shows(lola, "Yours to keep.");
    assert.equal(await lola.$$eval(".save .button.red", (all) => all.length), 1, "the main button keeps its color after saving");
    await press(lola, "Leave");
    await lola.waitForFunction(() => location.pathname === "/");
    for (const page of all) assert.deepEqual(page.errors, []);
  });

  test("Back and Leave ask before losing photos, and an error doesn't lose them", async (t) => {
    const page = await person(t, "#c22");
    await openBooth(page, "MAMA WOWIE MOMMY GWE", "one"); // The widest letters, as many as a name can have.
    await press(page, "Start now");
    await tap(page);
    await page.waitForSelector(".film", { timeout: 40_000 });
    const before = await photos(page);
    assert.equal(before.length, 1);
    await page.mouse.click(5, 5);
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => history.back());
      await shows(page, "Leave without saving?");
      await press(page, "Stay and save");
      assert.deepEqual(await photos(page), before);
    }
    await hiccup(page);
    await until(() => photos(page), (list) => JSON.stringify(list) === JSON.stringify(before), "photos survive an error");
    await press(page, "Decorate your photos");
    await page.waitForSelector(".tiny .print-line");
    await page.evaluate(() => document.fonts.ready);
    const cut = await page.$$eval(".tiny .sheet", (sheets) => sheets.flatMap((sheet) => [...sheet.querySelectorAll(".print-line")].filter((line) => line.firstElementChild!.getBoundingClientRect().width > line.getBoundingClientRect().width + 1).map((line) => `${sheet.className}: ${line.textContent}`)));
    assert.deepEqual(cut, [], "every printed line fits its paper");
    assert.ok(await page.$('aria/Ticket[role="radio"]'), "a frame is read out by its name alone");
    await press(page, "Filters");
    await page.waitForFunction(() => {
      const samples = [...document.querySelectorAll<HTMLCanvasElement>(".look .filtered")];
      return samples.length === 7 && samples.every((sample) => sample.width > 0);
    }, { timeout: 20_000 });
    // Back to a filter after going without one, which once showed the untouched photo.
    for (const look of ["Coin booth", "As it was", "Coin booth"]) {
      await (await page.$(`aria/${look}[role="radio"]`))!.evaluate((radio) => (radio as HTMLInputElement).click());
      await page.waitForFunction((bare) => { const photo = document.querySelector<HTMLCanvasElement>(".bench .filtered"); return bare ? !photo : photo?.width; }, { timeout: 20_000 }, look === "As it was");
    }
    const color = await page.$eval(".bench .filtered", (el) => {
      const { width, height } = el as HTMLCanvasElement;
      const { data } = (el as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height);
      let most = 0;
      for (let i = 0; i < data.length; i += 4) most = Math.max(most, Math.abs(data[i] - data[i + 2]));
      return most;
    });
    assert.ok(color < 40, `the coin booth prints without color: ${color}`);
    for (const frame of ["Long cat", "Studio"]) {
      await press(page, "Frames");
      await (await page.$(`aria/${frame}[role="radio"]`))!.evaluate((radio) => (radio as HTMLInputElement).click());
      await page.waitForFunction(() => { const photo = document.querySelector<HTMLCanvasElement>(".bench .filtered")!; return photo.width === Math.min(960, Math.ceil(photo.offsetWidth * devicePixelRatio)); }, { timeout: 5_000 });
    }
    await press(page, "Filters");
    await (await page.$('aria/As it was[role="radio"]'))!.evaluate((radio) => (radio as HTMLInputElement).click());
    await press(page, "Done");
    const editing = (open: boolean) => page.waitForFunction((open) => !!document.querySelector(".editor") === open, { timeout: 5_000 }, open).catch(() => assert.fail(`the editor never ${open ? "opened" : "closed"}`));
    await editing(false);
    await press(page, "Decorate your photos");
    await editing(true);
    await press(page, "Cancel");
    await editing(false); // Nothing changed, so nothing is asked.
    // By keyboard, since a click made by code doesn't move the focus.
    await page.focus(".save .button.red");
    await page.keyboard.press("Enter");
    await (await page.waitForSelector('aria/Long cat[role="radio"]'))!.evaluate((radio) => (radio as HTMLInputElement).click());
    await page.waitForSelector(".bench .theme-cat");
    await press(page, "Cancel");
    await shows(page, "Discard your changes?");
    await press(page, "Keep decorating");
    await page.waitForFunction(() => !document.querySelector(".ask[open]"));
    await pause(300);
    assert.ok(await page.$(".editor[open] .bench .theme-cat"), "keeping on loses nothing");
    await press(page, "Cancel");
    await press(page, "Discard");
    await editing(false);
    assert.ok(await page.$(".reveal-sheet .theme-studio"), "Cancel puts the print back");
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).innerText.trim()), "Decorate your photos", "the keyboard is back where it was");
    const retired = () => page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((name) => name.startsWith("frame:"))!;
      return JSON.parse(sessionStorage.getItem(key)!);
    });
    await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((name) => name.startsWith("frame:"))!;
      sessionStorage.setItem(key, JSON.stringify({ theme: "receipt", look: "gone", items: [] }));
    });
    await hiccup(page);
    await until(retired, (kept) => kept.theme === "studio" && kept.look === "plain", "a frame that was retired becomes the first one");
    const drawn = () => page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("frame:")).length);
    assert.equal(await drawn(), 1);
    await press(page, "Leave");
    await press(page, "Leave anyway");
    await page.waitForFunction(() => location.pathname === "/");
    await until(drawn, (kept) => kept === 0, "leaving erases what was drawn on the photos");
  });

  test("no question about photos a reload already lost", async (t) => {
    const page = await person(t, "#c22");
    await openBooth(page, "Mara", "one");
    await press(page, "Start now");
    await tap(page);
    await until(() => photos(page), (list) => list.length === 1, "one photo", 20_000);
    await page.reload();
    await shows(page, "the photos and video are gone");
    const back = await reopen(page, page.url());
    await shows(back, "the photos and video are gone");
    assert.equal(await back.$(".deadline"), null);
    await press(back, "Leave");
    await back.waitForFunction(() => location.pathname === "/", { timeout: 5000 });
  });

  test("Back leaves in one press once the photos are saved", async (t) => {
    const page = await person(t, "#c22");
    await openBooth(page, "Mara", "one", false);
    await press(page, "Start now");
    await tap(page);
    const saved = await page.waitForFunction(() => {
      const button = [...document.querySelectorAll("button")].find((button) => button.innerText.trim() === "Save photos");
      if (!button) return false;
      const names: string[] = [];
      const real = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { names.push(this.download); real.call(this); };
      button.click();
      button.click();
      return names;
    }, { timeout: 20_000 });
    await shows(page, "Yours to keep");
    assert.equal(((await saved.jsonValue()) as string[]).length, 1, "a double tap saves once");
    const back = async () => {
      await page.evaluate(() => history.back()).catch(() => {}); // The page may go before it can answer.
      await page.waitForFunction(() => !document.querySelector(".reveal"), { timeout: 5000 });
      await pause(1000);
      assert.equal(new URL(page.url()).origin, SITE);
    };
    await back();
    await page.goForward();
    await page.waitForSelector(".reveal");
    await page.reload();
    await page.waitForSelector(".reveal");
    await back();
  });

  test("a tap whose answer gets lost takes one photo, not two", async (t) => {
    const page = await person(t, "#c22");
    const url = await openBooth(page, "Mara", "two");
    await press(page, "Start now");
    await page.waitForSelector(ready);
    await fetch(`http://localhost:54321/slow/${new URL(url).pathname.slice(3)}/tap`);
    await tap(page);
    await pause(16_000);
    assert.equal(await page.$$eval(ready, (all) => all.length), 1);
    await tap(page);
    await page.waitForSelector(".film", { timeout: 40_000 });
  });

  test("someone can always start, and a closed browser gives up its seat", async (t) => {
    const [mara, jo, again] = await Promise.all(["#c22", "#2a2", "#c22"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara", "one", false);
    await stepIn(jo, url, "Jo", false);
    await until(() => seats(mara), (n) => n === 2, "both inside");
    assert.equal(await canStart(jo), false);
    await mara.close({ runBeforeUnload: false });
    await stepIn(again, url, "Mara", false);
    await until(() => canStart(jo), Boolean, "Jo can start once the host is gone", 50_000);
    await until(() => seats(again), (n) => n === 2, "no ghost of the first Mara", 50_000);
  });

  test("a copy of the tab doesn't cost the original its seat", async (t) => {
    const [mara, jo] = await Promise.all(["#c22", "#2a2"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara", "one", false);
    await stepIn(jo, url, "Jo", false);
    // Opened from the page, so it starts with a copy of its storage, as "Duplicate tab" does.
    const opened = new Promise<Page | null>((resolve) => mara.once("popup", resolve));
    await mara.evaluate((url) => void open(url), url);
    const copy = (await opened)!;
    await copy.waitForSelector("#name", { timeout: 20_000 });
    await copy.type("#name", "Copy");
    await press(copy, "Step inside");
    await until(() => seats(jo), (n) => n === 3, "the copy is its own person");

    // A page in the background has its id in storage, so this copy starts out as Mara and finds out it isn't.
    await mara.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const second = new Promise<Page | null>((resolve) => mara.once("popup", resolve));
    await mara.evaluate((url) => void open(url), url);
    const twin = (await second)!;
    await twin.waitForSelector("#name", { timeout: 20_000 });
    await twin.close();
    await copy.goto(SITE);
    await until(() => seats(jo), (n) => n === 2, "only the copy left");
    await pause(3000);
    assert.equal(await seats(jo), 2);
  });

  test("a host who closes the browser comes back as the host, and a second tab doesn't", async (t) => {
    const [mara, jo] = await Promise.all(["#c22", "#2a2"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara", "one", false);
    await stepIn(jo, url, "Jo", false);
    let back = await reopen(mara, url);
    await shows(back, "Welcome back");
    await back.type("#name", "Mara");
    await press(back, "Step inside");
    await until(() => canStart(back), Boolean, "still the host");
    const second = await back.browserContext().newPage();
    await second.goto(url);
    await shows(second, "already open in another tab");
    await stepIn(second, url, "Second", false);
    assert.equal(await canStart(second), false);
    await until(() => seats(jo), (n) => n === 3, "the second tab is its own person");

    await back.bringToFront();
    await press(back, "Start with 3");
    await tap(back);
    await shows(back, "Take another set");
    back = await reopen(back, url);
    await shows(back, "Take another set");

    // Someone else may use this browser next.
    await press(back, "Leave");
    await press(back, "Leave anyway");
    await back.waitForFunction(() => location.pathname === "/");
    await pause(500);
    assert.equal(await back.evaluate(() => localStorage.length), 0);
    back = await reopen(back, url);
    await back.waitForSelector("#name", { timeout: 20_000 });
  });

  test("whoever opened the link twice comes back as the one who stepped in", async (t) => {
    const [mara, jo] = await Promise.all(["#c22", "#2a2"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara", "one", false);
    await jo.goto(url);
    await jo.waitForSelector("#name");
    const used = await jo.browserContext().newPage();
    await stepIn(used, url, "Jo", false);
    await jo.close();
    await press(mara, "Start with 2");
    await tap(mara);
    await shows(used, "Look at you two");
    await shows(await reopen(used, url), "Look at you two");
  });

  test("says so when two people can't be connected", async (t) => {
    const blocked = () => {
      const real = RTCPeerConnection.prototype.setRemoteDescription as (description: RTCSessionDescriptionInit) => Promise<void>;
      RTCPeerConnection.prototype.setRemoteDescription = function (this: RTCPeerConnection, description: RTCSessionDescriptionInit) {
        return real.call(this, { type: description.type, sdp: description.sdp!.split("\r\n").filter((line) => !line.startsWith("a=candidate")).join("\r\n") });
      } as typeof real;
    };
    const [mara, jo] = await Promise.all([person(t, "#c22", blocked), person(t, "#2a2", blocked)]);
    const url = await openBooth(mara, "Mara");
    await stepIn(jo, url, "Jo");
    await shows(mara, "We can’t connect you to Jo", 30_000);
    assert.equal(await mara.$$eval(".seat video", (all) => all.length), 1);
    await shows(jo, "We can’t connect you to Mara", 30_000);
  });

  test("people without live messages still meet and count together", async (t) => {
    const silent = () => void (window.WebSocket = class extends WebSocket { constructor() { super("ws://localhost:1"); } });
    const [mara, jo, lola] = await Promise.all([person(t, "#c22", silent), person(t, "#2a2"), person(t, "#22c", silent)]);
    const all = [mara, jo, lola];
    const url = await openBooth(mara, "Mara", "one");
    await stepIn(jo, url, "Jo");
    await stepIn(lola, url, "Lola");
    for (const page of all) await live(page, ".people", 3, 30_000);
    await press(mara, "Start with 3");
    await Promise.all([jo, mara].map((page) => page.waitForSelector(ready)));
    // Lola has no line either, so she may come in a moment later.
    // What counts is that Jo is counting before the photo, not that a busy computer catches the one second of "1".
    await Promise.all([jo.waitForFunction(() => /^([123]|Smile!)$/.test(document.querySelector(".beat")?.textContent ?? ""), { timeout: 20_000, polling: 20 }), tap(mara)]);
    for (const page of all) await until(() => photos(page), (list) => list.length === 3, "three photos", 30_000);
  });

  test("nobody misses a photo when a live line dies without anyone noticing", async (t) => {
    const mortal = () => {
      const Real = window.WebSocket;
      const dead = () => (window as unknown as { dead?: boolean }).dead;
      window.WebSocket = class extends Real {
        constructor(...args: ConstructorParameters<typeof Real>) {
          super(...args);
          this.addEventListener("message", (event) => dead() && event.stopImmediatePropagation());
        }
        send(data: Parameters<WebSocket["send"]>[0]) { if (!dead()) super.send(data); }
      };
    };
    const [mara, jo] = await Promise.all([person(t, "#c22", mortal), person(t, "#2a2")]);
    const url = await openBooth(mara, "Mara", "two");
    await stepIn(jo, url, "Jo");
    await live(jo, ".people", 2);
    await press(mara, "Start with 2");
    await Promise.all([mara, jo].map((page) => page.waitForSelector(ready)));
    await mara.evaluate(() => void Object.assign(window, { dead: true }));
    for (const page of [mara, jo]) { // Once she can't tell them, once she isn't told.
      const flashes = [mara, jo].map((page) => page.waitForFunction(() => document.querySelector(".beat")?.textContent === "Smile!", { timeout: 12_000, polling: 20 }));
      await tap(page);
      await Promise.all(flashes);
      await pause(1000);
    }
    for (const page of [mara, jo]) await until(() => photos(page), (list) => list.length === 4, "four photos", 20_000);
  });

  test("someone who gives up their seat but keeps the call open is neither shown, heard nor sent anything", async (t) => {
    const [mara, jo] = await Promise.all(["#c22", "#2a2"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara");
    await stepIn(jo, url, "Jo");
    await live(jo, ".people", 2);
    await until(() => voices(mara), (n) => n === 1, "Mara hears Jo");
    // A changed page: it leaves the booth in the database, but never says so or hangs up.
    const me = await jo.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      return JSON.parse(sessionStorage.getItem("me")!) as { id: string; secret: string };
    });
    await jo.setOfflineMode(true);
    await fetch("http://localhost:54321/rest/v1/rpc/leave", { method: "POST", body: JSON.stringify({ p_code: new URL(url).pathname.slice(3), p_me: me.id, p_secret: me.secret }) });
    await until(() => seats(mara), (n) => n === 1, "Mara sees Jo is gone", 20_000);
    await pause(500);
    const frames = () => jo.$$eval(".seat video", (all) => all.map((video) => (video as HTMLVideoElement).getVideoPlaybackQuality().totalVideoFrames));
    const before = await frames();
    await pause(1500);
    const after = await frames();
    assert.equal(await voices(mara), 0);
    assert.equal(after.filter((n, i) => n > before[i]).length, 1, `only Jo's own camera still moves: ${before} then ${after}`);
  });

  test("whichever note between two browsers gets lost, they still connect", async (t) => {
    const losing = (kind: string) => `{
      const real = window.fetch;
      let lost = false;
      window.fetch = async (input, init) => {
        const response = await real(input, init);
        if (lost || !String(input).endsWith("take_notes") || !(await response.clone().text()).includes('"${kind}"')) return response;
        lost = true;
        throw new TypeError("lost");
      };
    }`;
    await Promise.all(["hi", "offer", "answer"].map(async (kind) => {
      const [mara, jo] = await Promise.all([person(t, "#c22", losing(kind)), person(t, "#2a2", losing(kind))]);
      await stepIn(jo, await openBooth(mara, "Mara"), "Jo");
      await live(jo, ".people", 2);
      await live(mara, ".people", 2);
    }));
  });

  test("an endless clip from a changed page doesn't cost the others the video", async (t) => {
    const [mara, jo] = await Promise.all([person(t, "#c22"), person(t, "#2a2")]);
    const url = await openBooth(mara, "Mara", "one");
    await stepIn(jo, url, "Jo");
    await live(mara, ".people", 2);
    await jo.evaluate(async () => {
      const Real = window.MediaRecorder;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      const drawing = setInterval(() => ctx.fillRect(0, 0, Math.random() * 300, 100), 500);
      const recorder = new Real(canvas.captureStream(), { mimeType: "video/webm" });
      const long = new Promise<Blob>((resolve) => (recorder.ondataavailable = (event) => resolve(event.data)));
      recorder.start();
      await new Promise((resolve) => setTimeout(resolve, 35_000));
      recorder.stop();
      clearInterval(drawing);
      const data = await long;
      window.MediaRecorder = class extends Real {
        set ondataavailable(tell: ((event: BlobEvent) => void) | null) { super.ondataavailable = () => tell?.({ data } as BlobEvent); }
      };
    });
    await press(mara, "Start with 2");
    await jo.waitForSelector(ready);
    await tap(mara);
    await mara.waitForSelector(".reveal");
    await mara.waitForSelector(".film", { timeout: 22_000 });
  });

  test("a clip that won't play is replaced by what was seen live", async (t) => {
    const broken = () => {
      window.MediaRecorder = class extends MediaRecorder {
        set ondataavailable(tell: ((event: BlobEvent) => void) | null) { super.ondataavailable = () => tell?.({ data: new Blob(["not a video"], { type: "video/webm" }) } as BlobEvent); }
      };
    };
    const [mara, jo] = await Promise.all([person(t, "#c22"), person(t, "#2a2", broken)]);
    const url = await openBooth(mara, "Mara", "one", false);
    await stepIn(jo, url, "Jo");
    await live(mara, ".people", 1);
    await press(mara, "Start with 2");
    await tap(mara);
    await mara.waitForSelector(".film video", { timeout: 40_000 });
    await live(mara, ".film", 1);
  });

  test("a phone that only plays videos loaded during a tap still makes the video", async (t) => {
    const saving = () => {
      const { play, load } = HTMLMediaElement.prototype;
      const allowed = new WeakSet<HTMLMediaElement>();
      let tapping = false;
      addEventListener("click", () => {
        tapping = true;
        setTimeout(() => (tapping = false));
      }, true);
      HTMLMediaElement.prototype.load = function () {
        if (tapping) allowed.add(this);
        load.call(this);
      };
      HTMLMediaElement.prototype.play = function () {
        return this.srcObject || tapping || allowed.has(this) ? play.call(this) : Promise.reject(new DOMException("No tap", "NotAllowedError"));
      };
    };
    const [page, jo] = await Promise.all([person(t, "#c22", saving), person(t, "#2a2")]);
    await stepIn(jo, await openBooth(page, "Mara", "one"), "Jo");
    await live(page, ".people", 2);
    await press(page, "Start with 2");
    await tap(page);
    await page.waitForSelector(".film video", { timeout: 40_000 });
    await page.waitForSelector(".film.paused");
    await page.click(".film");
    await live(page, ".film", 1);

    await until(() => photos(jo), (list) => list.length === 2, "both photos");
    await page.reload();
    await shows(page, "We couldn’t put your video together", 40_000); // No tap yet since the reload.
    await press(page, "Try again");
    await page.waitForSelector(".film video", { timeout: 40_000 });
  });

  test("a custom grid of eight makes a video with everyone the right way round", async (t) => {
    // Red on the camera's left, blue on its right. People see themselves mirrored, so blue comes first.
    const page = await person(t, "#c22", () => {
      const fill = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
        fill.call(this, x, y, w, h);
        if (w !== 1280) return;
        this.fillStyle = "#22c";
        fill.call(this, 640, 0, 640, h);
      };
    });
    await page.goto(`${SITE}/create`);
    await page.click('input[value="custom"]');
    await page.click('input[name="across"][value="2"]');
    assert.equal(await page.$$eval(".preview .split", (all) => all.length), 8);
    await press(page, "Open the booth");
    await page.waitForFunction(() => location.pathname.startsWith("/b/"));
    await stepIn(page, page.url(), "Mara");
    await shows(page, "Grid of eight");
    await press(page, "Start ");
    for (let n = 1; n <= 8; n++) {
      await shows(page, `Photo ${n} of 8`);
      await tap(page);
    }
    await page.waitForSelector(".film video", { timeout: 60_000 });
    assert.deepEqual(await filmed(page, ".split", [0.25, 0.75]), Array(8).fill("br"));
  });

  test("the long cat has no line across its neck in the video", async (t) => {
    const page = await person(t, "#c22");
    await openBooth(page, "Mara");
    await press(page, "Start ");
    for (let n = 1; n <= 3; n++) {
      await shows(page, `Photo ${n} of 3`);
      await tap(page);
    }
    await press(page, "Decorate your photos");
    await page.waitForSelector('input[value="cat"]');
    await page.$eval('input[value="cat"]', (input) => (input as HTMLInputElement).click());
    await press(page, "Done");
    const neck = await page.waitForFunction(() => {
      const video = document.querySelector<HTMLVideoElement>(".film video");
      if (!video || video.currentTime < 0.5) return;
      const ctx = Object.assign(document.createElement("canvas"), { width: video.videoWidth, height: video.videoHeight }).getContext("2d")!;
      ctx.drawImage(video, 0, 0);
      if (ctx.getImageData(5, 5, 1, 1).data[0] < 200) return; // Not the pink frame yet.
      // Down the cat's side, past where its head ends and its body starts.
      const { data } = ctx.getImageData(video.videoWidth * 0.125, video.videoWidth * 0.48, 1, video.videoWidth * 0.1);
      return { brightest: Math.max(...data.filter((_, i) => i % 4 === 0)) };
    }, { timeout: 60_000, polling: 100 });
    const { brightest } = (await neck.jsonValue())!;
    assert.ok(brightest < 60, `all of it is charcoal, but something has red ${brightest}`);
  });

  test("the prints on the homepage move", async (t) => {
    const page = await person(t, "#c22");
    await page.goto(SITE);
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLVideoElement>(".film video")].filter((video) => video.currentTime > 0.5).length === 2, { timeout: 20_000 });
    assert.deepEqual(page.errors, []);
  });

  test("a layout picked before the page is ready still counts", async (t) => {
    const page = await person(t, "#c22");
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.setRequestInterception(true);
    let cut: (() => Promise<void>) | undefined; // Loses the first try at opening a booth.
    page.on("request", (request) => {
      if (request.resourceType() === "script") held.then(() => request.continue());
      else if (!cut && request.method() === "POST" && request.url().endsWith("/open_booth")) cut = () => request.abort();
      else request.continue();
    });
    const opened = page.goto(`${SITE}/create`);
    await page.waitForSelector('input[value="grid"]');
    await page.click('input[value="grid"]');
    await page.click('button[type="submit"]');
    release();
    await opened;
    await press(page, "Open the booth");
    await shows(page, "Getting your booth ready.");
    await until(async () => !!cut, Boolean, "the booth was asked for");
    await cut!();
    await shows(page, "We couldn’t open a booth");
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Open the booth", "ready to try again");
    await press(page, "Open the booth");
    await page.waitForFunction(() => location.pathname.startsWith("/b/"));
    await stepIn(page, page.url(), "Mara", false);
    await shows(page, "Grid of six");
  });

  test("leaving while a booth is being opened or found doesn't pull anyone back", async (t) => {
    const page = await person(t, "#c22");
    let answer: (() => Promise<void>) | undefined;
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.method() === "POST" && /\/(open|read)_booth$/.test(request.url())) answer = () => request.continue();
      else request.continue();
    });
    const leaveFor = async (label: string, path: string) => {
      await until(async () => !!answer, Boolean, "the server was asked");
      await press(page, label);
      await page.waitForFunction((path) => location.pathname === path, {}, path);
      const heard = page.waitForResponse((response) => response.url().endsWith("_booth"));
      await answer!();
      answer = undefined;
      const said = await (await heard).json();
      await pause(1000);
      assert.equal(new URL(page.url()).pathname, path);
      return said;
    };
    await page.goto(`${SITE}/create`);
    await press(page, "Open the booth");
    assert.equal(await leaveFor("Join a booth", "/join"), true, "the booth was opened");
    await page.type("#invite", "ABCDEF");
    await press(page, "Join");
    assert.equal(await leaveFor("Create a booth", "/create"), null, "no such booth");
    assert.deepEqual(page.errors, []);
  });

  test("the booth survives losing the server", async (t) => {
    const [mara, jo, late] = await Promise.all(["#c22", "#2a2", "#22c"].map((color) => person(t, color)));
    const url = await openBooth(mara, "Mara", "one");
    await stepIn(jo, url, "Jo");
    await live(mara, ".people", 2);
    await late.goto(url);
    await late.waitForSelector("#name");
    await fetch(`http://localhost:54321/away/${new URL(url).pathname.slice(3)}`);
    await late.type("#name", "Late");
    await press(late, "Step inside");
    await shows(late, "We couldn’t reach the booth");
    await shows(mara, "Reconnecting", 25_000);
    await live(mara, ".people", 2);
    await fetch(`http://localhost:54321/back/${new URL(url).pathname.slice(3)}`);
    await mara.waitForFunction(() => !document.querySelector(".offline"), { timeout: 15_000 });
    await press(late, "Step inside");
    await until(() => seats(mara), (n) => n === 3, "the late one gets in");
    await live(jo, ".people", 2);
    await press(mara, "Start with 3");
    await tap(jo);
    for (const page of [mara, jo, late]) await until(() => photos(page), (list) => list.length === 2, "both photos", 30_000);
  });
});
