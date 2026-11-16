import type { AvifJob, AvifResult } from './avif.worker';

/** Browsers cannot encode AVIF from a canvas, so this uses the Rust encoder in a worker. */
export function encodeAvif(image: ImageData, quality: number): Promise<Blob> {
  const worker = new Worker(new URL('./avif.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Blob>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<AvifResult>) =>
      'bytes' in data
        ? resolve(new Blob([data.bytes], { type: 'image/avif' }))
        : reject(new Error(data.error));
    worker.onerror = (e) => reject(new Error(e.message || 'AVIF worker failed to start'));
    const job: AvifJob = { pixels: image.data, width: image.width, height: image.height, quality };
    worker.postMessage(job, [image.data.buffer]);
  }).finally(() => worker.terminate());
}
