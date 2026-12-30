import { remake, type FilterId } from "./looks";

export type Job = { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number; look: FilterId; seed: number };

/** Away from the page, which would freeze on phones otherwise. */
self.onmessage = ({ data: { data, w, h, look, seed } }: MessageEvent<Job>) => {
  remake(data, w, h, look, seed);
  self.postMessage(data, { transfer: [data.buffer] });
};
