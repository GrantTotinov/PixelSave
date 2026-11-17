// End-to-end check of the built Chrome (or Edge) extension in Playwright's Chromium.
// Images come from a local server, so this sends no traffic anywhere.
// Usage: pnpm e2e   (builds with --mode e2e first; add --headed to watch)
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import {
  BIG,
  isAvif,
  isJpg,
  isPng,
  isWebp,
  PNG,
  pixelsInPage,
  red,
  runner,
  startServer,
} from './fixtures.ts';

// Callbacks passed to sw.evaluate run inside the extension service worker.
declare const chrome: typeof import('wxt/browser').browser;

const { url, close } = await startServer();
const { check, finish } = runner();

// --edge: the Edge build in the installed Microsoft Edge instead of Playwright's Chromium.
const edge = process.argv.includes('--edge');
/** msedge.exe on Windows: the classic folder, or the newest EdgeCore version. Set EDGE to override. */
function findEdge(): string {
  const root = 'C:/Program Files (x86)/Microsoft';
  const classic = `${root}/Edge/Application/msedge.exe`;
  if (existsSync(classic)) return classic;
  const core = existsSync(`${root}/EdgeCore`) ? readdirSync(`${root}/EdgeCore`) : [];
  const newest = core
    .filter((v) => existsSync(`${root}/EdgeCore/${v}/msedge.exe`))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .pop();
  if (!newest) throw new Error('Microsoft Edge not found: set EDGE to the path of msedge.exe');
  return `${root}/EdgeCore/${newest}/msedge.exe`;
}
const EXT = resolve(edge ? '.output/edge-mv3-e2e' : '.output/chrome-mv3-e2e');
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'pixelsave-')), {
  ...(edge
    ? {
        executablePath: process.env.EDGE ?? findEdge(),
      }
    : { channel: 'chromium' }),
  headless: !process.argv.includes('--headed'),
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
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
    page.evaluate(pixelsInPage, [readFileSync(file).toString('base64'), mime] as const);

  const expectFile = async (src: string, format: string, magic: (b: Buffer) => boolean) => {
    const { item, badge } = await save(src, format);
    assert.ok(item, 'nothing was downloaded');
    assert.equal(item.state, 'complete', `download ${item.state}: ${item.error}`);
    assert.equal(badge, '', 'error badge is shown');
    const bytes = readFileSync(item.filename);
    assert.ok(magic(bytes), `wrong file signature: ${bytes.subarray(0, 12).toString('hex')}`);
    return item;
  };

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
  close();
}

finish(edge ? 'Edge' : 'Chromium');
