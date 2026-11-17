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
    // A plain file, not a Vite asset import: Firefox's background build would inline it as
    // a 1.3 MB base64 string, which store reviewers cannot tell apart from obfuscated code.
    const wasmUrl = browser.runtime.getURL('/avif.wasm');
    const job: AvifJob = {
      wasmUrl,
      pixels: image.data,
      width: image.width,
      height: image.height,
      quality,
    };
    worker.postMessage(job, [image.data.buffer]);
  }).finally(() => worker.terminate());
}
