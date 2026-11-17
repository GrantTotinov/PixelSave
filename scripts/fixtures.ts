// Shared by e2e.ts (Chromium) and e2e-firefox.ts: test images, a local server, file checks.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { crc32, deflateSync } from 'node:zlib';

/** RGBA PNG with pixel(x, y) as its colors. */
export function png(w: number, h: number, pixel: (x: number, y: number) => number[]): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (w * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Left half transparent, right half opaque red.
export const PNG = png(8, 8, (x) => (x >= 4 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
// Noise does not compress: about 5 MB, far over Chrome's 2 MB limit for data: URLs.
export const BIG = png(1200, 1200, () =>
  [...Array(3)].map(() => (Math.random() * 256) | 0).concat(255),
);

const FILES: Record<string, [string, string | Buffer]> = {
  '/photo.png': ['image/png', PNG],
  '/big.png': ['image/png', BIG],
  '/logo.svg': [
    'image/svg+xml',
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#00f"/></svg>',
  ],
  '/notes.txt': ['text/plain', 'not an image'],
};

/** Serves FILES on 127.0.0.1. The e2e builds have host access to 127.0.0.1 only, so
 * url(path, 'localhost') is the same server without access. */
export async function startServer() {
  const server = createServer((req, res) => {
    const file = FILES[req.url ?? ''];
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': file[0] }).end(file[1]);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return {
    url: (path: string, host = '127.0.0.1') => `http://${host}:${port}${path}`,
    close: () => server.close(),
  };
}

export const isJpg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
export const isWebp = (b: Buffer) =>
  b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
export const isPng = (b: Buffer) => b.subarray(0, 8).equals(PNG.subarray(0, 8));
export const isAvif = (b: Buffer) => b.toString('latin1', 4, 12) === 'ftypavif';
export const red = (px: number[]) => px[0]! > 200 && px[1]! < 60 && px[2]! < 60 && px[3] === 255;

/** Size and RGBA of pixel (1,1) (transparent in PNG) and (6,6) (red). Runs in a browser page. */
export async function pixelsInPage([b64, mime]: readonly [string, string]) {
  const blob = await (await fetch(`data:${mime};base64,${b64}`)).blob();
  const bmp = await createImageBitmap(blob);
  const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  const at = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data];
  return { w: bmp.width, h: bmp.height, a: at(1, 1), b: at(6, 6) };
}

export function runner() {
  const results: string[] = [];
  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      results.push(`PASS  ${name}`);
    } catch (err) {
      results.push(`FAIL  ${name}\n      ${(err as Error).message.split('\n')[0]}`);
    }
  };
  const finish = (label: string) => {
    console.log(results.join('\n'));
    if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
    console.log(`\nAll ${results.length} checks passed (${label}).`);
  };
  return { check, finish };
}
