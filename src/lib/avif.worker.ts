// Runs the Rust AVIF encoder (wasm/src/lib.rs) off the main thread. One worker per image:
// terminating it frees the encoder's memory, which can reach hundreds of MB for large photos.
export interface AvifJob {
  /** URL of public/avif.wasm. Passed in: workers have no runtime.getURL. */
  wasmUrl: string;
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  quality: number;
}
export type AvifResult = { bytes: Uint8Array<ArrayBuffer> } | { error: string };

interface Encoder {
  memory: WebAssembly.Memory;
  alloc(len: number): number;
  encode(ptr: number, width: number, height: number, quality: number, speed: number): number;
}

// rav1e speed 1-10. 10 is about 2.5x faster than 8 for about 30% larger files: a 1200x1200
// image takes about 1.5 s, a 12 MP photo about 13 s (single thread, measured on a desktop CPU).
const SPEED = 10;

async function load(wasmUrl: string): Promise<Encoder> {
  const module = await WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer());
  // v_frame (inside rav1e) tags one enum for wasm-bindgen, so the module lists a few
  // wasm-bindgen imports. Only wasm-bindgen's build step calls them, never the encoder.
  const imports: Record<string, Record<string, () => never>> = {};
  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    (imports[from] ??= {})[name] = () => {
      throw new Error(`unexpected wasm import call: ${name}`);
    };
  }
  return (await WebAssembly.instantiate(module, imports)).exports as unknown as Encoder;
}

self.onmessage = async ({ data }: MessageEvent<AvifJob>) => {
  try {
    const wasm = await load(data.wasmUrl);
    const ptr = wasm.alloc(data.pixels.length);
    new Uint8Array(wasm.memory.buffer, ptr, data.pixels.length).set(data.pixels);
    // Layout of the result: [u32 little-endian length][AVIF file]. 0 means the encoder failed.
    const out = wasm.encode(ptr, data.width, data.height, data.quality, SPEED);
    if (!out) throw new Error('AVIF encoder failed');
    const len = new DataView(wasm.memory.buffer).getUint32(out, true);
    const bytes = new Uint8Array(wasm.memory.buffer, out + 4, len).slice();
    // Options form: the DOM typings only know window.postMessage, workers accept it too.
    postMessage({ bytes } satisfies AvifResult, { transfer: [bytes.buffer] });
  } catch (err) {
    postMessage({ error: String(err) } satisfies AvifResult);
  }
};
