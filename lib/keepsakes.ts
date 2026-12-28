import type { Matrix } from "./design";
import { drawCover } from "./useCamera";

/** H.264 first, because photo apps on phones and Macs may refuse an MP4 with anything else inside. */
export const recordingType = () => ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));

type Box = { x: number; y: number; w: number; h: number };

function boxWithin(el: Element | Range, root: Element, scale: number): Box {
  const a = el.getBoundingClientRect();
  const b = root.getBoundingClientRect();
  return { x: (a.left - b.left) * scale, y: (a.top - b.top) * scale, w: a.width * scale, h: a.height * scale };
}

/** Firefox draws nothing for an SVG without a size, and ours only have a viewBox. */
async function svgImage(original: Element, w: number, h: number) {
  const svg = original.cloneNode(true) as Element;
  svg.setAttribute("width", `${w}`);
  svg.setAttribute("height", `${h}`);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  return image;
}

/** What fills one person's place: their photo, or their cut-paper stand-in. */
async function drawPerson(ctx: CanvasRenderingContext2D, half: Element, { x, y, w, h }: Box) {
  const picture = half.firstElementChild!;
  if (picture instanceof HTMLImageElement) {
    await picture.decode();
    drawCover(ctx, picture, picture.naturalWidth, picture.naturalHeight, x, y, w, h);
  } else {
    ctx.drawImage(await svgImage(picture, w, h), x, y, w, h);
  }
}

/** The four papers CSS draws with gradients. The rest are one flat color. Keep in step with app/themes.css. */
function drawGround(ctx: CanvasRenderingContext2D, sheet: Element, rem: number) {
  const { width: w, height: h } = ctx.canvas;
  const fill = (color: string, ...box: [number, number, number, number]) => {
    ctx.fillStyle = color;
    ctx.fillRect(...box);
  };
  if (sheet.matches(".theme-timezones")) {
    fill("#8cc4e8", 0, 0, w / 2, h);
    fill("#1b2342", w / 2, 0, w / 2, h);
  } else if (sheet.matches(".theme-birthday")) {
    fill("#f79ab4", 0, 0, w, h);
    fill("#fff", 0, h - rem / 4, w, rem / 4);
  } else if (sheet.matches(".theme-airmail")) {
    fill("#f8f4ea", 0, 0, w, h);
    ctx.save();
    ctx.translate(w, h);
    ctx.rotate((-135 * Math.PI) / 180);
    for (let x = 0; x < w + h; x += 2.4 * rem) {
      fill("#d42f3a", x, -w - h, 0.7 * rem, 2 * (w + h));
      fill("#2456a6", x + 1.2 * rem, -w - h, 0.7 * rem, 2 * (w + h));
    }
    ctx.restore();
    fill("#f8f4ea", rem / 2, rem / 2, w - rem, h - rem);
  } else if (sheet.matches(".theme-picnic")) {
    fill("#fffaf0", 0, 0, w, h);
    for (let y = 0; y < h; y += 1.6 * rem) fill("rgb(203 48 48 / 0.45)", 0, y, w, 0.8 * rem);
    for (let i = 0; i < 12; i++) fill("rgb(203 48 48 / 0.45)", (i * w) / 12, 0, w / 24, h);
  } else {
    fill(getComputedStyle(sheet).getPropertyValue("--ground"), 0, 0, w, h);
  }
}

/** The Front page theme: `grayscale(1) contrast(1.15)`. */
const GRAY = [0.2445, 0.8225, 0.083, -0.075] as const;
const NEWSPRINT: Matrix = [GRAY, GRAY, GRAY];

/** Safari has no canvas filters, so do what the page's color matrix does by hand. */
function recolor(ctx: CanvasRenderingContext2D, matrix: Matrix) {
  const picture = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const { data } = picture;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    for (let c = 0; c < 3; c++) data[i + c] = matrix[c][0] * r + matrix[c][1] * g + matrix[c][2] * b + matrix[c][3] * 255;
  }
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

async function drawPrintedLine(ctx: CanvasRenderingContext2D, sheet: Element, scale: number) {
  const foot = sheet.querySelector(".foot")!;
  const span = foot.firstElementChild!;
  const rule = parseFloat(getComputedStyle(foot).borderTopWidth) * scale;
  const style = getComputedStyle(span);
  const plate = boxWithin(span, sheet, scale);
  if (rule) {
    const { x, y, w, h } = boxWithin(foot, sheet, scale);
    ctx.fillStyle = getComputedStyle(foot).borderTopColor;
    ctx.fillRect(x, y, w, rule);
    ctx.fillRect(x, y + h - rule, w, rule);
  }
  ctx.fillStyle = style.backgroundColor;
  ctx.beginPath();
  ctx.roundRect(plate.x, plate.y, plate.w, plate.h, parseFloat(style.borderRadius) * scale);
  ctx.fill();

  ctx.fillStyle = style.color;
  ctx.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
  await document.fonts.load(ctx.font, span.textContent!);
  ctx.letterSpacing = `${(parseFloat(style.letterSpacing) || 0) * scale}px`;
  // Take each line where the browser broke it.
  const text = span.firstChild as Text;
  const lines: { words: string; box: Box }[] = [];
  for (const { index, 0: word } of text.data.matchAll(/\S+/g)) {
    const range = document.createRange();
    range.setStart(text, index);
    range.setEnd(text, index + word.length);
    const box = boxWithin(range, sheet, scale);
    const line = lines.at(-1);
    if (line && Math.abs(line.box.y - box.y) < 1) {
      line.words += ` ${word}`;
      line.box.w = box.x + box.w - line.box.x;
    } else lines.push({ words: word, box });
  }
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
  for (const { words, box } of lines) {
    ctx.fillText(style.textTransform === "uppercase" ? words.toUpperCase() : words, box.x, box.y + (box.h * up) / (up + down), box.w + 1);
  }
}

/** The outline of a photo on the sheet, `grow` pixels bigger all round. */
function framePath({ x, y, w, h }: Box, radius: number, grow = 0) {
  const path = new Path2D();
  path.roundRect(x - grow, y - grow, w + 2 * grow, h + 2 * grow, radius && radius + grow);
  return path;
}

function blankCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Everything the page's CSS does to the colors of a photo, first to last. */
const tintsOf = (sheet: Element, look: Matrix | null) => [look, sheet.matches(".theme-frontpage") ? NEWSPRINT : null].filter((matrix) => matrix !== null);

/** Paints a `Sheet` that is on the page, upright, without its decorations. Positions come from the page, so the two can't drift apart. */
async function paintSheet(sheet: Element, look: Matrix | null, width: number) {
  await document.fonts.ready;
  const size = sheet.getBoundingClientRect();
  const scale = width / size.width;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * scale;
  const canvas = blankCanvas(width, 2 * Math.round((size.height * scale) / 2)); // Video needs even sides.
  const ctx = canvas.getContext("2d")!;

  ctx.textRendering = "optimizeLegibility"; // Or handwriting gets other letter shapes than on the page.
  drawGround(ctx, sheet, rem);
  for (const [, url] of getComputedStyle(sheet).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) {
    const art = new DOMParser().parseFromString(await (await fetch(url)).text(), "image/svg+xml").documentElement;
    const [, , boxW, boxH] = art.getAttribute("viewBox")!.split(" ").map(Number);
    const h = (width * boxH) / boxW;
    const lift = sheet.matches(".theme-airmail") ? 0.6 * rem : 0;
    ctx.drawImage(await svgImage(art, width, h), 0, url.includes("-top") ? 0 : canvas.height - h - lift, width, h);
  }

  const frames: { split: Element; box: Box; path: Path2D }[] = [];
  for (const split of sheet.querySelectorAll(".split")) {
    const box = boxWithin(split, sheet, scale);
    const style = getComputedStyle(split);
    const radius = parseFloat(style.borderRadius) * scale;
    const edge = parseFloat(style.outlineWidth) * scale;
    const path = framePath(box, radius);
    frames.push({ split, box, path });
    if (edge) {
      ctx.fillStyle = style.outlineColor;
      ctx.fill(framePath(box, radius, edge));
    }
    const photo = blankCanvas(Math.ceil(box.w), Math.ceil(box.h)).getContext("2d", { willReadFrequently: true })!;
    for (const half of split.querySelectorAll(".half")) await drawPerson(photo, half, boxWithin(half, split, scale));
    for (const tint of tintsOf(sheet, look)) recolor(photo, tint);
    ctx.save();
    ctx.clip(path);
    ctx.drawImage(photo.canvas, box.x, box.y);
    ctx.restore();
  }
  await drawPrintedLine(ctx, sheet, scale);
  ctx.letterSpacing = "0px";
  return { canvas, ctx, scale, frames };
}

export async function printSheet(sheet: Element, look: Matrix | null): Promise<Blob> {
  const { canvas, ctx, scale } = await paintSheet(sheet, look, 1200);
  await drawPlaced(ctx, sheet, scale);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/png"));
}

/** `recolor` for moving pictures, on the graphics chip. By hand is too slow at 30 frames a second. */
function tinter(width: number, height: number, tints: Matrix[]) {
  const canvas = blankCanvas(width, height);
  const gl = tints.length ? canvas.getContext("webgl") : null;
  if (!gl) {
    return (layer: CanvasRenderingContext2D) => {
      for (const tint of tints) recolor(layer, tint);
      return layer.canvas;
    };
  }
  const program = gl.createProgram();
  // Colors arrive multiplied by alpha, so alpha doubles as the 1 that the added amount needs.
  const steps = tints.map((_, i) => `c = clamp(c * tint[${i}], 0., c.a);`).join("");
  for (const [type, code] of [
    [gl.VERTEX_SHADER, "attribute vec2 at; varying vec2 uv; void main() { uv = at; gl_Position = vec4(at * 2. - 1., 0, 1); }"],
    [gl.FRAGMENT_SHADER, `precision highp float; varying vec2 uv; uniform sampler2D layer; uniform mat4 tint[${tints.length}]; void main() { vec4 c = texture2D(layer, uv); ${steps} gl_FragColor = c; }`],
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
  gl.uniformMatrix4fv(gl.getUniformLocation(program, "tint"), false, tints.flatMap((tint) => [...tint.flat(), 0, 0, 0, 1]));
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

/** What was filmed of one person, best first, and where it plays. Clips straight from a camera are mirrored, like the preview people posed to. */
type Tile = { takes: Blob[]; box: Box; mirror: boolean };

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
          const { box, mirror } = tiles[i];
          if (v && v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) drawCover(ctx, v, v.videoWidth, v.videoHeight, box.x, box.y, box.w, box.h, mirror);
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

/** What was filmed, by photo, then by person. */
export type Clips = Blob[][][];

/** Phones can only play a few videos at once. Past this, each photo's clips are joined into one first. */
export const AT_ONCE = 6;

/** Joins the clips of each photo into one, a photo at a time. Anyone without a clip stays as they are in the photo. */
export async function joinClips(sheet: Element, clips: Clips, signal: AbortSignal): Promise<Clips> {
  const joined: Clips = [];
  for (const [n, split] of [...sheet.querySelectorAll(".split")].entries()) {
    const canvas = blankCanvas(960, 720);
    const ctx = canvas.getContext("2d")!;
    const scale = canvas.width / split.getBoundingClientRect().width;
    const tiles: Tile[] = [];
    for (const [i, half] of [...split.querySelectorAll(".half")].entries()) {
      const box = boxWithin(half, split, scale);
      const takes = clips[n][i];
      await drawPerson(ctx, half, box);
      if (takes.length) tiles.push({ takes, box, mirror: true });
    }
    // One photo's clips failing must not cost the others theirs.
    joined.push([tiles.length ? await film(canvas, tiles, (play) => play(ctx), signal).then((clip) => [clip], (error) => (signal.throwIfAborted(), console.warn(error), [])) : []]);
  }
  return joined;
}

/** H.264 at the level we record allows about two million pixels. */
const MAX_PIXELS = 1_900_000;

/** The print, moving: every photo plays its own clip in the same frame. Stickers, text and filters stay on the photos. */
export async function filmSheet(sheet: Element, clips: Clips, signal: AbortSignal): Promise<Blob> {
  const size = sheet.getBoundingClientRect();
  const width = 2 * Math.floor(Math.min(1080, Math.sqrt((MAX_PIXELS * size.width) / size.height)) / 2);
  const { canvas, ctx, scale, frames } = await paintSheet(sheet, null, width);
  const tiles = frames.flatMap(({ split, box }, n) => {
    const halves = [...split.querySelectorAll(".half")];
    const isJoined = clips[n].length < halves.length;
    return clips[n].flatMap((takes, i) => (takes.length ? { takes, box: isJoined ? box : boxWithin(halves[i], sheet, scale), mirror: !isJoined } : []));
  });
  const photos = new Path2D();
  for (const { path } of frames) photos.addPath(path);
  const layer = blankCanvas(width, canvas.height).getContext("2d")!;
  const tint = tinter(width, canvas.height, tintsOf(sheet, null));

  return film(canvas, tiles, (play) => {
    play(layer);
    ctx.save();
    ctx.clip(photos);
    ctx.drawImage(tint(layer), 0, 0);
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
