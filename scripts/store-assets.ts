// Renders the toolbar icons (public/icon/*.png) and the store images (store/assets/) from
// store/icon.svg and the built extension's own pages.
// Usage: pnpm build:chrome && pnpm store:assets
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

// Callbacks passed to sw.evaluate run inside the extension service worker.
declare const chrome: typeof import('wxt/browser').browser;

const OUT = 'store/assets';
const EXT = resolve('.output/chrome-mv3');
const ICON = readFileSync('store/icon.svg', 'utf8');

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { font-family: system-ui, 'Segoe UI', Roboto, sans-serif; color: #1b1f23; }
  .brand { background: linear-gradient(135deg, #4f46e5, #6d28d9); color: #fff; }
`;

async function render(page: Page, name: string, width: number, height: number, html: string) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>${BASE_CSS}</style>${html}`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${OUT}/${name}.png  ${width} x ${height}`);
}

async function icon(page: Page, path: string, size: number, art = size, pad = 0) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}</style><div style="width:${art}px;height:${art}px;margin:${pad}px">${ICON}</div>`,
  );
  await page.screenshot({ path, omitBackground: true });
  console.log(`${path}  ${size} x ${size}`);
}

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'pixelsave-')), {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
try {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const id = new URL(sw.url()).host;
  await new Promise((r) => setTimeout(r, 500)); // let onInstalled finish
  await sw.evaluate(() =>
    chrome.storage.local.set({
      savedCount: 214,
      installedAt: Date.now(),
      reviewPromptDismissed: true,
    }),
  );
  const page = await ctx.newPage();
  await page.emulateMedia({ colorScheme: 'light' });

  for (const size of [16, 32, 48, 128]) await icon(page, `public/icon/${size}.png`, size);
  // Chrome Web Store icon: 96 x 96 artwork inside 128 x 128 with transparent padding.
  await icon(page, `${OUT}/store-icon-128.png`, 128, 96, 16);
  await icon(page, `${OUT}/edge-logo-300.png`, 300);

  // Raw captures of the extension's own pages.
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto(`chrome-extension://${id}/options.html`);
  await page.waitForTimeout(400);
  const settings = await page.locator('main').screenshot();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`chrome-extension://${id}/welcome.html`);
  await page.waitForTimeout(300);
  const welcome = await page.locator('main').screenshot();

  const img = (buf: Buffer, style: string) =>
    `<img src="data:image/png;base64,${buf.toString('base64')}" style="${style}">`;
  const caption = (title: string, sub: string) =>
    `<h1 style="font-size:46px;line-height:1.15">${title}</h1><p style="font-size:22px;opacity:.88;margin-top:18px;line-height:1.45">${sub}</p>`;
  const panel = 'border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.35);background:#fff';
  // Element screenshots stop at the border of main: give the page back its margin.
  const card = `${panel};padding:20px 24px`;

  // A generic page with an image and a right-click menu: no browser chrome, no real site.
  const menuItem = (label: string, extra = '') =>
    `<div style="padding:7px 18px;font-size:15px;${extra}">${label}</div>`;
  await render(
    page,
    '1-menu',
    1280,
    800,
    `<div class="brand" style="height:800px;display:flex;align-items:center;gap:70px;padding:0 70px">
      <div style="max-width:470px">${caption('Right-click. Save as PNG, JPG, WebP or AVIF.', 'Any image on any site, in the format you need. Converted on your device, nothing is uploaded.')}</div>
      <div style="position:relative;width:640px;height:520px;${panel};overflow:hidden">
        <div style="height:36px;background:#eef0f3;border-bottom:1px solid #dde1e6"></div>
        <div style="margin:36px 0 0 40px;width:340px;height:240px;border-radius:10px;background:linear-gradient(160deg,#fbbf24 0%,#f97316 38%,#7c3aed 72%,#1e1b4b 100%);position:relative;overflow:hidden">
          <div style="position:absolute;left:-40px;right:-40px;bottom:-70px;height:160px;border-radius:50%;background:#1e1b4b"></div>
        </div>
        <div style="margin:22px 0 0 40px;width:300px;height:12px;border-radius:6px;background:#e5e7eb"></div>
        <div style="margin:10px 0 0 40px;width:220px;height:12px;border-radius:6px;background:#e5e7eb"></div>
        <div style="position:absolute;left:190px;top:150px;width:230px;padding:6px 0;background:#fff;border:1px solid #d1d5db;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.18);color:#1f2937">
          ${menuItem('Open image in new tab')}${menuItem('Copy image')}
          <div style="border-top:1px solid #e5e7eb;margin:5px 0"></div>
          ${menuItem('<span style="display:inline-flex;align-items:center;gap:8px"><span style="width:16px;height:16px;display:inline-block">' + ICON + '</span>Save image as</span><span style="float:right">›</span>', 'background:#ede9fe')}
        </div>
        <div style="position:absolute;left:422px;top:226px;width:130px;padding:6px 0;background:#fff;border:1px solid #d1d5db;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.18);color:#1f2937">
          ${menuItem('PNG')}${menuItem('JPG', 'background:#ede9fe')}${menuItem('WebP')}${menuItem('AVIF')}
        </div>
      </div>
    </div>`,
  );

  await render(
    page,
    '2-settings',
    1280,
    800,
    `<div class="brand" style="height:800px;display:flex;align-items:center;justify-content:center;gap:70px;padding:40px 70px">
      <div style="max-width:470px">${caption('Small files when you need them.', 'Pick the quality, a maximum file size or a maximum width and height. Metadata such as GPS location is removed.')}</div>
      ${img(settings, `width:520px;${card}`)}
    </div>`,
  );

  await render(
    page,
    '3-welcome',
    1280,
    800,
    `<div class="brand" style="height:800px;display:flex;align-items:center;justify-content:center;gap:70px;padding:40px 70px">
      <div style="max-width:470px">${caption('One site at a time.', 'PixelSave never asks for access to all websites. The first time you save from a site, your browser asks you, and PixelSave only reads the image you picked.')}</div>
      ${img(welcome, `width:560px;${card}`)}
    </div>`,
  );

  await render(
    page,
    '4-privacy',
    1280,
    800,
    `<div class="brand" style="height:800px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:28px">
      <div style="width:120px;height:120px">${ICON}</div>
      <h1 style="font-size:56px">Converted on your device.</h1>
      <p style="font-size:28px;opacity:.9">No uploads. No tracking. No ads. Open source.</p>
    </div>`,
  );

  const tile = (w: number, h: number, scale: number) => `
    <div class="brand" style="width:${w}px;height:${h}px;display:flex;align-items:center;gap:${24 * scale}px;padding:0 ${36 * scale}px">
      <div style="width:${96 * scale}px;height:${96 * scale}px;flex:none">${ICON}</div>
      <div><h1 style="font-size:${40 * scale}px">PixelSave</h1>
      <p style="font-size:${17 * scale}px;margin-top:${8 * scale}px;opacity:.92;line-height:1.35">Save any image as PNG, JPG, WebP or AVIF</p></div>
    </div>`;
  await render(page, 'promo-small-440x280', 440, 280, tile(440, 280, 1));
  await render(page, 'promo-marquee-1400x560', 1400, 560, tile(1400, 560, 2.4));
} finally {
  await ctx.close();
}
