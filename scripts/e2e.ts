// End-to-end check of the built Chrome extension in Playwright's Chromium.
// Images come from a local server, so this sends no traffic anywhere.
// Usage: pnpm e2e   (builds with --mode e2e first; add --headed to watch)
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { chromium } from 'playwright';

// Callbacks passed to sw.evaluate run inside the extension service worker.
declare const chrome: typeof import('wxt/browser').browser;

/** RGBA PNG with pixel(x, y) as its colors. */
function png(w: number, h: number, pixel: (x: number, y: number) => number[]): Buffer {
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
const PNG = png(8, 8, (x) => (x >= 4 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
// Noise does not compress: about 6 MB, far over Chrome's 2 MB limit for data: URLs.
const BIG = png(1200, 1200, () => [...Array(3)].map(() => (Math.random() * 256) | 0).concat(255));
const FILES: Record<string, [string, string | Buffer]> = {
  '/photo.png': ['image/png', PNG],
  '/big.png': ['image/png', BIG],
  '/logo.svg': [
    'image/svg+xml',
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#00f"/></svg>',
  ],
  '/notes.txt': ['text/plain', 'not an image'],
};
const server = createServer((req, res) => {
  const file = FILES[req.url ?? ''];
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': file[0] }).end(file[1]);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address() as AddressInfo;
// The e2e manifest has host access to 127.0.0.1 only. "localhost" is the same server without it.
const url = (path: string, host = '127.0.0.1') => `http://${host}:${port}${path}`;

const EXT = resolve('.output/chrome-mv3-e2e');
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'pixelsave-')), {
  channel: 'chromium',
  headless: !process.argv.includes('--headed'),
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const results: string[] = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn();
    results.push(`PASS  ${name}`);
  } catch (err) {
    results.push(`FAIL  ${name}\n      ${(err as Error).message.split('\n')[0]}`);
  }
};

try {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const setSettings = (patch: Record<string, unknown>) =>
    sw.evaluate((s) => chrome.storage.sync.set({ settings: { schemaVersion: 1, ...s } }), {
      quality: 92,
      maxKB: 0,
      maxSide: 0,
      askWhereToSave: false,
      ...patch,
    });
  await setSettings({});
  const page = await ctx.newPage();
  const messages = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8'));

  /** Runs a save like a menu click would, then returns the finished download (if any). */
  const save = (src: string, format: string) =>
    sw.evaluate(
      async ([src, format]) => {
        await chrome.downloads.erase({});
        // pixelsave is set by the e2e build only (see background.ts).
        const { pixelsave } = globalThis as unknown as {
          pixelsave: { save: (src: string, format: string) => Promise<void> };
        };
        await pixelsave.save(src, format);
        let [item] = await chrome.downloads.search({});
        for (let i = 0; i < 50 && item?.state === 'in_progress'; i++) {
          await new Promise((r) => setTimeout(r, 100));
          [item] = await chrome.downloads.search({ id: item.id });
        }
        return {
          item,
          badge: await chrome.action.getBadgeText({}),
          title: await chrome.action.getTitle({}),
        };
      },
      [src, format] as const,
    );

  /** Size and RGBA of pixel (1,1) (transparent in the source) and (6,6) (red). */
  const pixels = (file: string, mime: string) =>
    page.evaluate(
      async ([b64, mime]) => {
        const blob = await (await fetch(`data:${mime};base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
        ctx.drawImage(bmp, 0, 0);
        const at = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data];
        return { w: bmp.width, h: bmp.height, a: at(1, 1), b: at(6, 6) };
      },
      [readFileSync(file).toString('base64'), mime],
    );

  const expectFile = async (src: string, format: string, magic: (b: Buffer) => boolean) => {
    const { item, badge } = await save(src, format);
    assert.ok(item, 'nothing was downloaded');
    assert.equal(item.state, 'complete', `download ${item.state}: ${item.error}`);
    assert.equal(badge, '', 'error badge is shown');
    const bytes = readFileSync(item.filename);
    assert.ok(magic(bytes), `wrong file signature: ${bytes.subarray(0, 12).toString('hex')}`);
    return item;
  };
  const isJpg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isWebp = (b: Buffer) =>
    b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
  const isPng = (b: Buffer) => b.subarray(0, 8).equals(PNG.subarray(0, 8));
  const isAvif = (b: Buffer) => b.toString('latin1', 4, 12) === 'ftypavif';
  const red = (px: number[]) => px[0]! > 200 && px[1]! < 60 && px[2]! < 60 && px[3] === 255;

  await check('PNG to JPG: transparent pixels turn white, not black', async () => {
    const item = await expectFile(url('/photo.png'), 'jpg', isJpg);
    const { a, b } = await pixels(item.filename, 'image/jpeg');
    assert.ok(
      a.slice(0, 3).every((v) => v! >= 245),
      `transparent pixel became ${a}`,
    );
    assert.ok(red(b), `red pixel became ${b}`);
  });

  await check('PNG to WebP keeps transparency', async () => {
    const item = await expectFile(url('/photo.png'), 'webp', isWebp);
    const { a, b } = await pixels(item.filename, 'image/webp');
    assert.ok(a[3]! < 10, `alpha became ${a[3]}`);
    assert.ok(red(b), `red pixel became ${b}`);
  });

  await check('PNG to PNG is lossless', async () => {
    const item = await expectFile(url('/photo.png'), 'png', isPng);
    const { a, b } = await pixels(item.filename, 'image/png');
    assert.deepEqual(
      [a, b],
      [
        [0, 0, 0, 0],
        [255, 0, 0, 255],
      ],
    );
  });

  await check('PNG to AVIF (Rust encoder) keeps transparency', async () => {
    const item = await expectFile(url('/photo.png'), 'avif', isAvif);
    const { w, a, b } = await pixels(item.filename, 'image/avif');
    assert.equal(w, 8);
    assert.ok(a[3]! < 10, `alpha became ${a[3]}`);
    assert.ok(red(b), `red pixel became ${b}`);
  });

  await check('Maximum file size: quality goes down until it fits', async () => {
    await setSettings({ maxKB: 400 });
    try {
      for (const format of ['jpg', 'webp'] as const) {
        const item = await expectFile(url('/big.png'), format, format === 'jpg' ? isJpg : isWebp);
        assert.ok(item.fileSize <= 400 * 1024, `${format}: ${item.fileSize} bytes`);
        assert.ok(item.fileSize > 100 * 1024, `${format}: needlessly small, ${item.fileSize}`);
      }
    } finally {
      await setSettings({});
    }
  });

  await check('Maximum width or height scales down, never up', async () => {
    await setSettings({ maxSide: 4 });
    try {
      const item = await expectFile(url('/photo.png'), 'png', isPng);
      assert.deepEqual(Object.values(await pixels(item.filename, 'image/png')).slice(0, 2), [4, 4]);
      const svg = await expectFile(url('/logo.svg'), 'png', isPng);
      assert.deepEqual(Object.values(await pixels(svg.filename, 'image/png')).slice(0, 2), [4, 2]);
    } finally {
      await setSettings({});
    }
  });

  await check('SVG to PNG', async () => {
    const item = await expectFile(url('/logo.svg'), 'png', isPng);
    const { w, h, a } = await pixels(item.filename, 'image/png');
    assert.deepEqual([w, h, a], [20, 10, [0, 0, 255, 255]]);
  });

  await check(
    `A ${(BIG.length / 1e6).toFixed(1)} MB image saves (over the 2 MB data: URL limit)`,
    async () => {
      const item = await expectFile(url('/big.png'), 'png', isPng);
      assert.ok(item.fileSize > 2_000_000, `only ${item.fileSize} bytes`);
    },
  );

  await check('data: URL images need no site access', async () => {
    await expectFile(`data:image/png;base64,${PNG.toString('base64')}`, 'jpg', isJpg);
  });

  const expectError = async (src: string, format: string, key: string) => {
    const { item, badge, title } = await save(src, format);
    assert.equal(item, undefined, 'something was downloaded');
    assert.equal(badge, '!');
    assert.equal(title, messages[key].message);
  };

  await check('A site without access cannot be read', () =>
    expectError(url('/photo.png', 'localhost'), 'png', 'errorFetch'),
  );
  await check('HTTP 404 shows an error', () =>
    expectError(url('/missing.png'), 'png', 'errorFetch'),
  );
  await check('A page that is not an image shows an error', () =>
    expectError(url('/notes.txt'), 'png', 'errorDecode'),
  );
  const extPage = (name: string) => `chrome-extension://${new URL(sw.url()).host}/${name}.html`;
  const shots = process.argv.includes('--screenshots') ? '.output/screenshots' : undefined;
  const screenshot = async (name: string) => {
    if (!shots) return;
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.screenshot({ path: `${shots}/${name}-${scheme}.png`, fullPage: true });
    }
  };

  await check('Settings page shows why the last save failed', async () => {
    await page.goto(extPage('options'));
    const box = page.locator('#last-error');
    assert.equal(await box.textContent(), messages.errorDecode.message);
    assert.ok(await box.isVisible());
    await screenshot('options-error');
  });

  await check('The next good save clears the error badge and the message', async () => {
    await expectFile(url('/photo.png'), 'png', isPng);
    await page.reload();
    assert.equal(await page.locator('#last-error').isVisible(), false);
  });

  await check('Settings page: counter, links and saving a field', async () => {
    await page.goto(extPage('options'));
    assert.match((await page.locator('#saved-count').textContent()) ?? '', /: \d+$/);
    const report = new URL((await page.locator('#report').getAttribute('href')) ?? '');
    assert.deepEqual(
      [...report.searchParams.keys()],
      ['template', 'version', 'browser', 'language'],
    );
    await page.locator('#max-kb').fill('250');
    await page.locator('#max-kb').blur();
    await page.waitForTimeout(200);
    const { settings } = (await sw.evaluate(() => chrome.storage.sync.get('settings'))) as {
      settings: { maxKB: number };
    };
    assert.equal(settings.maxKB, 250);
    await screenshot('options');
    await setSettings({});
  });

  await check('Welcome page opened on install', async () => {
    assert.ok(ctx.pages().some((p) => p.url() === extPage('welcome')));
    await page.goto(extPage('welcome'));
    assert.ok(await page.locator('h1').textContent());
    await screenshot('welcome');
  });
} finally {
  await ctx.close();
  server.close();
}

console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
console.log(`\nAll ${results.length} checks passed. Files: ${basename(EXT)}`);
