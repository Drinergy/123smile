import { placeOf } from "./booth";
import type { FilterId } from "./looks";
import type { Job } from "./looks.worker";
import { drawCover } from "./useCamera";

export type Box = { x: number; y: number; w: number; h: number };

export function boxWithin(el: Element | Range, root: Element, scale: number): Box {
  const a = el.getBoundingClientRect();
  const b = root.getBoundingClientRect();
  return { x: (a.left - b.left) * scale, y: (a.top - b.top) * scale, w: a.width * scale, h: a.height * scale };
}

/** Firefox draws nothing for an SVG without a size, and ours only have a viewBox. */
export async function svgImage(original: Element, w: number, h: number) {
  const svg = original.cloneNode(true) as Element;
  svg.setAttribute("width", `${w}`);
  svg.setAttribute("height", `${h}`);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  return image;
}

/** What fills one person's place: their photo, or their cut-paper stand-in. */
export async function drawPerson(ctx: CanvasRenderingContext2D, half: Element, { x, y, w, h }: Box) {
  const picture = half.firstElementChild!;
  if (picture instanceof HTMLImageElement) {
    await picture.decode();
    drawCover(ctx, picture, picture.naturalWidth, picture.naturalHeight, x, y, w, h);
  } else {
    ctx.drawImage(await svgImage(picture, w, h), x, y, w, h);
  }
}

export function blankCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

type Order = { job: Job; resolve: (data: Job["data"]) => void; reject: (error: Error) => void };
let worker: Worker | undefined;
let doing: Order | undefined;
const waiting: Order[] = [];

/** Loads the filters before they are needed, while the connection is there. */
export function openDarkroom() {
  if (worker) return worker;
  const opened = new Worker(new URL("./looks.worker.ts", import.meta.url), { type: "module" });
  const finish = () => {
    const done = doing;
    doing = undefined;
    return done;
  };
  opened.onmessage = ({ data }) => {
    finish()?.resolve(data);
    next();
  };
  opened.onerror = () => {
    opened.terminate();
    worker = undefined; // The next photo starts a fresh one.
    finish()?.reject(new Error("The filter broke"));
    next();
  };
  return (worker = opened);
}
/** One photo at a time, newest first, so trying out filters doesn't wait for the ones already passed. */
function next() {
  if (doing || !waiting.length) return;
  const room = openDarkroom();
  doing = waiting.pop()!;
  room.postMessage(doing.job, [doing.job.data.buffer]);
}
const remakeAway = (job: Job) =>
  new Promise<Job["data"]>((resolve, reject) => {
    waiting.push({ job, resolve, reject });
    next();
  });

/** The date a video tape or an early digital camera burns into the picture. */
async function burnDate(ctx: CanvasRenderingContext2D, look: FilterId, at: number) {
  if (look !== "tape" && look !== "digicam") return;
  ctx.resetTransform();
  const date = new Date(at);
  const s = ctx.canvas.width / 960;
  ctx.font = `700 ${(look === "tape" ? 38 : 40) * s}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}, monospace`;
  await document.fonts.load(ctx.font).catch(() => {}); // Offline, any typewriter font will do.
  if (look === "tape") {
    const words = date.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase().replace(",", "");
    ctx.shadowColor = "#141414";
    ctx.shadowOffsetX = ctx.shadowOffsetY = 3 * s;
    ctx.fillStyle = "#f0f0f0";
    ctx.fillText("PLAY", 46 * s, 80 * s);
    ctx.fillText(words, 46 * s, 664 * s);
    ctx.beginPath();
    for (const [x, y] of [[156, 53], [156, 81], [180, 67]]) ctx.lineTo(x * s, y * s);
    ctx.fill();
  } else {
    const [year, month, day] = [date.getFullYear() % 100, date.getMonth() + 1, date.getDate()];
    ctx.textAlign = "right";
    ctx.shadowColor = "#ff6a00";
    ctx.shadowBlur = 12 * s;
    ctx.fillStyle = "#ffb43c";
    ctx.fillText(`'${year} ${month} ${day}`, 914 * s, 672 * s);
  }
}

const KEEP = 25; // A tray of 7 filters, and sheets of six: the one being decorated, the finished one behind it, and the filter just left.
const developed = new Map<string, Promise<HTMLCanvasElement>>();

/** A `.split` with the filter it asks for, 960 wide, or 480 for a small sample. The page and the saved file use the same one. */
export function develop(split: HTMLElement): Promise<HTMLCanvasElement> {
  const { look, pose, at, small } = split.dataset;
  const halves = [...split.querySelectorAll(":scope > .half")];
  const width = small ? 480 : 960;
  // Photos are long data addresses, so a length and a piece from the middle stand for them.
  const pictures = halves.map(({ firstElementChild: el }) => (el instanceof HTMLImageElement ? `${el.src.length}${el.src.slice(el.src.length / 2, el.src.length / 2 + 60)}` : "paper"));
  const key = [look, pose, at, width, ...pictures].join();
  const ready = developed.get(key);
  if (ready) {
    developed.delete(key); // Back in as the newest.
    developed.set(key, ready);
    return ready;
  }
  const making = (async () => {
    const canvas = blankCanvas(width, width * 0.75);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.scale(width / 1200, width / 1200);
    // Not measured on the page, where the print lies tilted.
    for (const [seat, half] of halves.entries()) await drawPerson(ctx, half, placeOf(halves.length, seat));
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const made = await remakeAway({ data, w: canvas.width, h: canvas.height, look: look as FilterId, seed: Number(pose) });
    ctx.putImageData(new ImageData(made, canvas.width, canvas.height), 0, 0);
    if (at) await burnDate(ctx, look as FilterId, Number(at));
    return canvas;
  })();
  developed.set(key, making);
  making.catch(() => developed.delete(key));
  if (developed.size > KEEP) developed.delete(developed.keys().next().value!);
  return making;
}
