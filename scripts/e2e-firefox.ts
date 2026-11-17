// End-to-end check of the built Firefox extension in the installed Firefox, over WebDriver BiDi
// (Node's built-in WebSocket, no extra dependency). Images come from a local server.
// Usage: pnpm e2e:firefox   (needs Firefox; set FIREFOX to its path if it is not the default)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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

const FIREFOX =
  process.env.FIREFOX ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Mozilla Firefox/firefox.exe'
    : process.platform === 'darwin'
      ? '/Applications/Firefox.app/Contents/MacOS/firefox'
      : 'firefox');
const EXT = resolve('.output/firefox-mv3-e2e');
const ID = 'pixelsave@granttotinov';
// A fixed internal UUID, so the test knows the moz-extension:// address of the settings page.
const UUID = '6a1e3c2b-0d4f-4b8a-9c5e-7f2a1b3c4d5e';
const WELCOME = `moz-extension://${UUID}/welcome.html`;

const { url, close } = await startServer();
const { check, finish } = runner();

const profile = mkdtempSync(join(tmpdir(), 'pixelsave-ff-'));
const downloads = join(profile, 'downloads');
mkdirSync(downloads);
const prefs: Record<string, unknown> = {
  'extensions.webextensions.uuids': JSON.stringify({ [ID]: UUID }),
  'browser.download.dir': downloads,
  'browser.download.folderList': 2,
  'browser.download.useDownloadDir': true,
  'browser.download.always_ask_before_handling_new_types': false,
  'browser.shell.checkDefaultBrowser': false,
  'browser.startup.homepage_override.mstone': 'ignore',
  'datareporting.policy.dataSubmissionEnabled': false,
  'toolkit.telemetry.reportingpolicy.firstRun': false,
  'app.update.disabledForTesting': true,
};
writeFileSync(
  join(profile, 'user.js'),
  Object.entries(prefs)
    .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
    .join('\n'),
);

const firefox = spawn(
  FIREFOX,
  ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0'],
  {
    stdio: ['ignore', 'ignore', 'pipe'],
    // Lets BiDi run scripts in moz-extension:// pages. Only this throwaway test instance.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  },
);
const wsUrl = await new Promise<string>((resolveUrl, reject) => {
  let log = '';
  const timer = setTimeout(
    () => reject(new Error(`no BiDi address from Firefox:\n${log}`)),
    30_000,
  );
  firefox.stderr.on('data', (chunk: Buffer) => {
    log += chunk;
    const match = /WebDriver BiDi listening on (ws:\/\/\S+)/.exec(log);
    if (match) {
      clearTimeout(timer);
      resolveUrl(`${match[1]}/session`);
    }
  });
  firefox.on('exit', (code) => reject(new Error(`Firefox exited (${code}):\n${log}`)));
});

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(String(data));
  const waiter = pending.get(msg.id);
  if (!waiter) return; // events
  pending.delete(msg.id);
  if (msg.type === 'error') waiter.reject(new Error(`${msg.error}: ${msg.message}`));
  else waiter.resolve(msg.result);
};
const bidi = <T = Record<string, unknown>>(method: string, params: object = {}) =>
  new Promise<T>((res, rej) => {
    const id = nextId++;
    pending.set(id, { resolve: res as (v: unknown) => void, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

try {
  await bidi('session.new', { capabilities: {} });
  await bidi('webExtension.install', { extensionData: { type: 'path', path: EXT } });
  // BiDi may not navigate to moz-extension:// pages, but PixelSave opens its welcome page on
  // install: that tab has the full extension API, like the "Allow and save" window.
  let context: string | undefined;
  for (let i = 0; i < 50 && !context; i++) {
    const { contexts } = await bidi<{ contexts: { context: string; url: string }[] }>(
      'browsingContext.getTree',
    );
    context = contexts.find((c) => c.url === WELCOME)?.context;
    if (!context) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(context, 'welcome page did not open on install');

  /** Runs `fn(arg)` in the welcome page (full extension API access) and returns its JSON result. */
  const run = async <T>(fn: string, arg: unknown = null): Promise<T> => {
    const { result, exceptionDetails } = await bidi<{
      result?: { value?: string };
      exceptionDetails?: { text: string };
    }>('script.evaluate', {
      expression: `(async () => JSON.stringify(await (${fn})(${JSON.stringify(arg)})))()`,
      target: { context },
      awaitPromise: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return JSON.parse(result?.value ?? 'null') as T;
  };

  const setSettings = (patch: Record<string, unknown>) =>
    run(`(s) => browser.storage.sync.set({ settings: { schemaVersion: 1, ...s } })`, {
      quality: 92,
      maxKB: 0,
      maxSide: 0,
      askWhereToSave: false,
      ...patch,
    });
  await setSettings({});

  interface Item {
    filename: string;
    state: string;
    error?: string;
    fileSize: number;
  }
  /** The same path as the "Allow and save" window: a 'save' message to the background page. */
  const save = (src: string, format: string) =>
    run<{ item?: Item; badge: string; title: string }>(
      `async ([src, format]) => {
        await browser.downloads.erase({});
        await browser.runtime.sendMessage({ type: 'save', src, format });
        let [item] = await browser.downloads.search({});
        for (let i = 0; i < 50 && item?.state === 'in_progress'; i++) {
          await new Promise((r) => setTimeout(r, 100));
          [item] = await browser.downloads.search({ id: item.id });
        }
        return {
          item,
          badge: await browser.action.getBadgeText({}),
          title: await browser.action.getTitle({}),
        };
      }`,
      [src, format],
    );
  const pixels = (file: string, mime: string) =>
    run<{ w: number; h: number; a: number[]; b: number[] }>(pixelsInPage.toString(), [
      readFileSync(file).toString('base64'),
      mime,
    ]);
  const expectFile = async (src: string, format: string, magic: (b: Buffer) => boolean) => {
    const { item, badge } = await save(src, format);
    assert.ok(item, 'nothing was downloaded');
    assert.equal(item.state, 'complete', `download ${item.state}: ${item.error}`);
    assert.equal(badge, '', 'error badge is shown');
    const bytes = readFileSync(item.filename);
    assert.ok(magic(bytes), `wrong file signature: ${bytes.subarray(0, 12).toString('hex')}`);
    return item;
  };
  const messages = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8'));

  await check('PNG to JPG: transparent pixels turn white', async () => {
    const item = await expectFile(url('/photo.png'), 'jpg', isJpg);
    assert.ok(item.filename.endsWith('photo.jpg'), item.filename);
    const { a, b } = await pixels(item.filename, 'image/jpeg');
    assert.ok(
      a.slice(0, 3).every((v) => v >= 245),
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

  await check('PNG to AVIF (Rust encoder in a worker of the background page)', async () => {
    const item = await expectFile(url('/photo.png'), 'avif', isAvif);
    const { a, b } = await pixels(item.filename, 'image/avif');
    assert.ok(a[3]! < 10, `alpha became ${a[3]}`);
    assert.ok(red(b), `red pixel became ${b}`);
  });

  await check('SVG to PNG', async () => {
    const item = await expectFile(url('/logo.svg'), 'png', isPng);
    const { w, h, a } = await pixels(item.filename, 'image/png');
    assert.deepEqual([w, h, a], [20, 10, [0, 0, 255, 255]]);
  });

  await check(`A ${(BIG.length / 1e6).toFixed(1)} MB image saves`, async () => {
    const item = await expectFile(url('/big.png'), 'png', isPng);
    assert.ok(item.fileSize > 2_000_000, `only ${item.fileSize} bytes`);
  });

  await check('Maximum file size', async () => {
    await setSettings({ maxKB: 400 });
    try {
      const item = await expectFile(url('/big.png'), 'jpg', isJpg);
      assert.ok(item.fileSize <= 400 * 1024 && item.fileSize > 100 * 1024, `${item.fileSize}`);
    } finally {
      await setSettings({});
    }
  });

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
  await check('A page that is not an image shows an error', () =>
    expectError(url('/notes.txt'), 'png', 'errorDecode'),
  );
} finally {
  ws.close();
  firefox.kill();
  close();
  await new Promise((r) => setTimeout(r, 500)); // let Firefox release the profile
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}

finish('Firefox');
