import { blankCanvas, boxWithin, develop, drawPerson, svgImage, type Box } from "./darkroom";
import { drawCover } from "./useCamera";

/** H.264 first, because photo apps on phones and Macs may refuse an MP4 with anything else inside. */
export const recordingType = () => ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));

/** The drawings behind an element, front to back. */
const artOf = (el: Element) => [...getComputedStyle(el).backgroundImage.matchAll(/url\("([^"]+)"\)/g)].map(([, url]) => url);
const loadArt = async (url: string) => new DOMParser().parseFromString(await (await fetch(url)).text(), "image/svg+xml").documentElement;

/** The paper: a flat color, then its art. The last background is the lowest, as in CSS. */
async function drawPaper(ctx: CanvasRenderingContext2D, sheet: Element) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = getComputedStyle(sheet).getPropertyValue("--ground");
  ctx.fillRect(0, 0, width, height);
  for (const url of artOf(sheet).reverse()) {
    const art = await loadArt(url);
    const [, , boxW, boxH] = art.getAttribute("viewBox")!.split(" ").map(Number);
    const h = Math.round((width * boxH) / boxW); // Or half a pixel of the ground shows as a line where the art ends.
    art.setAttribute("preserveAspectRatio", "none");
    // The side strip repeats a whole number of times, like `background-repeat: round`. Whole pixels, so no seams.
    const times = url.includes("-side") ? Math.max(1, Math.round(height / h)) : 1;
    const each = times > 1 ? height / times : h;
    const image = await svgImage(art, width, Math.ceil(each));
    for (let i = 0; i < times; i++) {
      const y = url.includes("-base") ? height - h : Math.round(i * each);
      ctx.drawImage(image, 0, y, width, times > 1 ? Math.round((i + 1) * each) - y : h);
    }
  }
}

/** The Front page frame: `grayscale(1) contrast(1.15)`. How much red, green and blue go in, then what is added. */
const NEWSPRINT = [0.2445, 0.8225, 0.083, -0.075] as const;
const isNewsprint = (sheet: Element) => sheet.matches(".theme-frontpage");
/** By hand, since Safari has no canvas filters. */
function toNewsprint(ctx: CanvasRenderingContext2D) {
  const picture = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const { data } = picture;
  const [r, g, b, add] = NEWSPRINT;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = r * data[i] + g * data[i + 1] + b * data[i + 2] + add * 255;
  ctx.putImageData(picture, 0, 0);
}

/** Stickers and lettering, in the order they were added. */
async function drawPlaced(ctx: CanvasRenderingContext2D, sheet: Element, scale: number) {
  for (const el of sheet.querySelectorAll(".placed")) {
    const style = getComputedStyle(el);
    ctx.save();
    ctx.translate(parseFloat(style.left) * scale, parseFloat(style.top) * scale);
    ctx.rotate(((parseFloat(style.rotate) || 0) * Math.PI) / 180);
    const art = el.querySelector("svg");
    if (art) {
      const size = parseFloat(style.width) * scale;
      ctx.drawImage(await svgImage(art, size, size), -size / 2, -size / 2, size, size);
    } else {
      ctx.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
      await document.fonts.load(ctx.font, el.textContent!);
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
      ctx.strokeStyle = style.getPropertyValue("-webkit-text-stroke-color");
      ctx.lineWidth = parseFloat(style.getPropertyValue("-webkit-text-stroke-width")) * scale;
      ctx.fillStyle = style.color;
      ctx.strokeText(el.textContent, 0, (up - down) / 2);
      ctx.fillText(el.textContent, 0, (up - down) / 2);
    }
    ctx.restore();
  }
}

async function drawPrintedLines(ctx: CanvasRenderingContext2D, sheet: Element, scale: number) {
  for (const span of sheet.querySelectorAll(".print-line > span")) {
    const style = getComputedStyle(span);
    ctx.fillStyle = style.color;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    await document.fonts.load(ctx.font, span.textContent!);
    ctx.letterSpacing = `${(parseFloat(style.letterSpacing) || 0) * scale}px`;
    const { x, y, w, h } = boxWithin(span, sheet, scale);
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
    ctx.fillText(style.textTransform === "uppercase" ? span.textContent!.toUpperCase() : span.textContent!, x, y + (h * up) / (up + down), w + 1);
  }
  ctx.letterSpacing = "0px";
}

function framePath({ x, y, w, h }: Box, radius: number) {
  const path = new Path2D();
  path.roundRect(x, y, w, h, radius);
  return path;
}

/** Paints a `Sheet` that is on the page, upright, without its decorations. Positions come from the page, so the two can't drift apart. */
async function paintSheet(sheet: Element, filtered: boolean, width: number) {
  await document.fonts.ready;
  const size = sheet.getBoundingClientRect();
  const scale = width / size.width;
  const canvas = blankCanvas(width, 2 * Math.round((size.height * scale) / 2)); // Video needs even sides.
  const ctx = canvas.getContext("2d")!;

  ctx.textRendering = "optimizeLegibility"; // Or handwriting gets other letter shapes than on the page.
  await drawPaper(ctx, sheet);

  const frames: { split: Element; box: Box; path: Path2D }[] = [];
  for (const split of sheet.querySelectorAll<HTMLElement>(".split")) {
    const mount = split.parentElement!;
    for (const url of artOf(mount)) {
      const { x, y, w, h } = boxWithin(mount, sheet, scale);
      ctx.drawImage(await svgImage(await loadArt(url), w, h), x, y, w, h);
    }
    const box = boxWithin(split, sheet, scale);
    const path = framePath(box, parseFloat(getComputedStyle(split).borderRadius) * scale);
    frames.push({ split, box, path });
    const photo = blankCanvas(Math.ceil(box.w), Math.ceil(box.h)).getContext("2d", { willReadFrequently: true })!;
    if (filtered && split.dataset.look) photo.drawImage(await develop(split), 0, 0, photo.canvas.width, photo.canvas.height);
    else for (const half of split.querySelectorAll(".half")) await drawPerson(photo, half, boxWithin(half, split, scale));
    if (isNewsprint(sheet)) toNewsprint(photo);
    ctx.save();
    ctx.clip(path);
    ctx.drawImage(photo.canvas, box.x, box.y);
    ctx.restore();
  }
  await drawPrintedLines(ctx, sheet, scale);
  return { canvas, ctx, scale, frames };
}

export async function printSheet(sheet: Element): Promise<Blob> {
  const { canvas, ctx, scale } = await paintSheet(sheet, true, 1200);
  await drawPlaced(ctx, sheet, scale);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/png"));
}

/** `toNewsprint` for moving pictures, on the graphics chip. By hand is too slow at 30 frames a second. */
function newsprinter(width: number, height: number) {
  const canvas = blankCanvas(width, height);
  const gl = canvas.getContext("webgl");
  if (!gl) {
    return (layer: CanvasRenderingContext2D) => {
      toNewsprint(layer);
      return layer.canvas;
    };
  }
  const program = gl.createProgram();
  // Colors arrive multiplied by alpha, so alpha doubles as the 1 that the added amount needs.
  for (const [type, code] of [
    [gl.VERTEX_SHADER, "attribute vec2 at; varying vec2 uv; void main() { uv = at; gl_Position = vec4(at * 2. - 1., 0, 1); }"],
    [gl.FRAGMENT_SHADER, `precision highp float; varying vec2 uv; uniform sampler2D layer; uniform vec4 ink; void main() { vec4 c = texture2D(layer, uv); gl_FragColor = vec4(vec3(clamp(dot(c, ink), 0., c.a)), c.a); }`],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.uniform4f(gl.getUniformLocation(program, "ink"), ...NEWSPRINT);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  return (layer: CanvasRenderingContext2D) => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.canvas);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return canvas;
  };
}

const FPS = 30;
const LONGEST_MS = 10_000; // A clip is one count, 5.5 seconds. Someone's changed page could send an endless one.
const PATIENCE_MS = 5_000;

const within = <T>(ms: number, promise: Promise<T>) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Took too long")), ms))]);

const happens = (el: EventTarget, type: string) => new Promise((resolve) => el.addEventListener(type, resolve, { once: true }));

/** An iPhone saving battery only plays a video by itself if it was loaded during a tap once, so each tap keeps enough of them ready. */
const players: HTMLVideoElement[] = [];
export function readyPlayers() {
  while (players.length < 2 * AT_ONCE) { // A run that was cancelled may still hold its own.
    const video = document.createElement("video");
    video.muted = video.playsInline = true;
    video.preload = "auto";
    players.push(video);
  }
  for (const video of players) video.load(); // All of them: after a reload, some were made without a tap.
}

/** The clip playing, or null if this browser can't manage it. One bad clip must not cost everyone the video. */
const roll = (video: HTMLVideoElement) => within(PATIENCE_MS, video.play()).then(() => video, () => null);

/** Holds the clip on its first frame, or gives null if it can't go back. */
async function cue(video: HTMLVideoElement) {
  video.pause();
  const seeked = happens(video, "seeked");
  video.currentTime = 0;
  return within(PATIENCE_MS, seeked).then(() => video, () => null);
}

/** Where a clip plays. Clips straight from a camera are mirrored, like the preview people posed to. `from` is the part of a joined clip to show. */
type Spot = { box: Box; from?: Box };
type Tile = { takes: Blob[]; spots: Spot[] };

/** Plays the clips together and records `canvas`, so it takes as long as the clips do. `paint` draws one moment, using `play` for the clips. */
async function film(canvas: HTMLCanvasElement, tiles: Tile[], paint: (play: (ctx: CanvasRenderingContext2D) => void) => void, signal: AbortSignal): Promise<Blob> {
  if (players.length < tiles.length) readyPlayers();
  const used = players.splice(0, tiles.length);
  /** The first take this browser can play. Older iPhones can't play what Chrome films. */
  const start = async (video: HTMLVideoElement, takes: Blob[]) => {
    for (const take of takes) {
      URL.revokeObjectURL(video.src);
      video.src = URL.createObjectURL(take);
      if (await roll(video)) return video;
    }
    return null;
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  let stream: MediaStream | undefined;

  try {
    const rolled = await Promise.all(tiles.map(({ takes }, i) => start(used[i], takes)));
    // Some started sooner than others, so hold them all at the top, then go together.
    const cued = await Promise.all(rolled.map((v) => v && cue(v)));
    const videos = await Promise.all(cued.map((v) => v && roll(v)));
    const rolling = videos.filter((v) => v !== null);
    if (!rolling.length) throw new Error("No clip would play");
    signal.throwIfAborted();

    const draw = () =>
      paint((ctx) =>
        videos.forEach((v, i) => {
          if (!v || v.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
          for (const { box, from } of tiles[i].spots) {
            // Two pixels in, or the neighbor's color shows along the edge.
            if (from) ctx.drawImage(v, from.x + 2, from.y + 2, from.w - 4, from.h - 4, box.x, box.y, box.w, box.h);
            else drawCover(ctx, v, v.videoWidth, v.videoHeight, box.x, box.y, box.w, box.h, true);
          }
        }),
      );
    draw();
    stream = canvas.captureStream(FPS);
    const recorder = new MediaRecorder(stream, { mimeType: recordingType(), videoBitsPerSecond: 8_000_000 });
    const made = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => (event.data.size ? resolve(event.data) : reject(new Error("Empty recording")));
      recorder.onerror = () => reject(new Error("Recording failed"));
    });
    made.catch(() => {}); // Awaited below, unless the run ends first.
    recorder.start();
    await new Promise<void>((resolve, reject) => {
      const started = Date.now();
      signal.addEventListener("abort", () => reject(signal.reason));
      recorder.addEventListener("error", () => reject(new Error("Recording failed")));
      timer = setInterval(() => {
        draw();
        if (rolling.every((v) => v.ended || v.error) || Date.now() - started > LONGEST_MS) resolve();
      }, 1000 / FPS);
    });
    recorder.stop();
    return await within(PATIENCE_MS, made);
  } finally {
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    for (const video of used) {
      URL.revokeObjectURL(video.src);
      video.removeAttribute("src");
      video.load();
    }
    players.push(...used);
  }
}

/** One recording, best take first, and who it shows. `from` is where they are in it, once several people share one. */
export type Reel = { takes: Blob[]; shows: { frame: number; person: number; from?: Box }[] };

/** Phones can only play a few videos at once. Past this, clips are joined first, this many people into each. */
export const AT_ONCE = 6;

/** H.264 at the level we record allows about two million pixels. */
const MAX_PIXELS = 1_900_000;

/** Puts people side by side in fewer clips. It doesn't depend on the frame, only on the shape of each place. */
export async function joinClips(sheet: Element, reels: Reel[], signal: AbortSignal): Promise<Reel[]> {
  const splits = [...sheet.querySelectorAll(".split")];
  const joined: Reel[] = [];
  for (let first = 0; first < reels.length; first += AT_ONCE) {
    const group = reels.slice(first, first + AT_ONCE);
    const places = group.map(({ shows: [{ frame, person }] }) => boxWithin(splits[frame].querySelectorAll(".half")[person], splits[frame], 960 / splits[frame].getBoundingClientRect().width));
    const [w, h] = [Math.max(...places.map((p) => p.w)), Math.max(...places.map((p) => p.h))];
    const columns = Math.min(3, group.length);
    const rows = Math.ceil(group.length / columns);
    const shrink = Math.min(1, Math.sqrt(MAX_PIXELS / (columns * w * rows * h)));
    const [cellW, cellH] = [w, h].map((side) => 2 * Math.ceil((side * shrink) / 2));
    const boxes = places.map((p, i) => ({ x: (i % columns) * cellW, y: Math.floor(i / columns) * cellH, w: p.w * shrink, h: p.h * shrink }));
    const canvas = blankCanvas(columns * cellW, rows * cellH);
    // One group failing must not cost the others theirs.
    const clip = await film(canvas, group.map(({ takes }, i) => ({ takes, spots: [{ box: boxes[i] }] })), (play) => play(canvas.getContext("2d")!), signal).catch((error) => (signal.throwIfAborted(), console.warn(error), null));
    if (clip) joined.push({ takes: [clip], shows: group.map(({ shows: [who] }, i) => ({ ...who, from: boxes[i] })) });
  }
  return joined;
}

/** The print, moving: every photo plays its own clip in the same frame. Stickers, text and filters stay on the photos. */
export async function filmSheet(sheet: Element, reels: Reel[], signal: AbortSignal): Promise<Blob> {
  const size = sheet.getBoundingClientRect();
  const width = 2 * Math.floor(Math.min(1080, Math.sqrt((MAX_PIXELS * size.width) / size.height)) / 2);
  const { canvas, ctx, scale, frames } = await paintSheet(sheet, false, width);
  const tiles = reels.map(({ takes, shows }) => ({ takes, spots: shows.map(({ frame, person, from }) => ({ box: boxWithin(frames[frame].split.querySelectorAll(".half")[person], sheet, scale), from })) }));
  const photos = new Path2D();
  for (const { path } of frames) photos.addPath(path);
  const layer = blankCanvas(width, canvas.height).getContext("2d")!;
  const finish = isNewsprint(sheet) ? newsprinter(width, canvas.height) : (video: CanvasRenderingContext2D) => video.canvas;

  return film(canvas, tiles, (play) => {
    play(layer);
    ctx.save();
    ctx.clip(photos);
    ctx.drawImage(finish(layer), 0, 0);
    ctx.restore();
  }, signal);
}

/** iPads call themselves Macs, but no Mac has a touch screen. */
const isAppleTouch = () => /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Apple's share sheet can put both in the photo library at once. Android's may only list apps to send to, so it downloads. */
export async function saveFiles(files: File[]): Promise<"shared" | "downloaded" | "cancelled"> {
  if (isAppleTouch() && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  for (const [i, file] of files.entries()) {
    // Some browsers drop the second of two downloads started at once.
    if (i) await new Promise((next) => setTimeout(next, 600));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  return "downloaded";
}
