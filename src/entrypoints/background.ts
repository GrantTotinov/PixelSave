import { convertImage, objectUrl, SaveError, type ErrorKey } from '../lib/convert';
import { fileName } from '../lib/filename';
import { FORMATS, isFormat, LABELS, type Format } from '../lib/formats';
import { t } from '../lib/i18n';
import type { ConvertReply, Message } from '../lib/messages';
import { loadSettings, type EncodeOptions } from '../lib/settings';
import { requestSite } from '../lib/site';
import { loadStats } from '../lib/stats';

export default defineBackground(() => {
  const createMenus = async () => {
    await browser.contextMenus.removeAll(); // creating an existing id fails
    browser.contextMenus.create({ id: 'save', title: t('menuSaveAs'), contexts: ['image'] });
    for (const format of Object.keys(FORMATS) as Format[]) {
      browser.contextMenus.create({
        id: format,
        parentId: 'save',
        title: LABELS[format],
        contexts: ['image'],
      });
    }
  };
  // Also on startup: Chrome keeps the menu across restarts, Firefox's event page may not.
  browser.runtime.onStartup.addListener(() => void createMenus());

  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    await createMenus();
    if (reason === 'install') {
      await browser.storage.local.set({ installedAt: Date.now() });
      await browser.tabs.create({ url: browser.runtime.getURL('/welcome.html') });
    }
  });

  // Errors show as a red "!" on the toolbar button, with the reason in its tooltip and at the
  // top of the settings page it opens. No notifications: that would be one more permission.
  const showError = async (key: ErrorKey) => {
    await browser.storage.session.set({ lastError: key });
    await browser.action.setBadgeBackgroundColor({ color: '#d93025' });
    await browser.action.setBadgeText({ text: '!' });
    await browser.action.setTitle({ title: t(key) });
  };
  // AVIF and size limits can take seconds: show that PixelSave is working.
  const showBusy = async () => {
    await browser.action.setBadgeBackgroundColor({ color: '#5b6570' });
    await browser.action.setBadgeText({ text: '…' });
  };
  const clearBadge = async () => {
    await browser.action.setBadgeText({ text: '' });
    await browser.action.setTitle({ title: t('extName') });
  };
  const saved = async () => {
    await clearBadge();
    await browser.storage.session.remove('lastError');
    // ponytail: read-modify-write, two saves finishing in the same instant can count once.
    const { savedCount } = await loadStats();
    await browser.storage.local.set({ savedCount: savedCount + 1 });
  };

  let offscreen: Promise<void> | undefined;
  const ensureOffscreen = () =>
    (offscreen ??= (async () => {
      // The service worker may have restarted while the document stayed open.
      const open = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
      if (open.length > 0) return;
      await browser.offscreen.createDocument({
        url: browser.runtime.getURL('/offscreen.html'),
        reasons: ['BLOBS'],
        justification: 'Convert images and give the result to the downloads API as a blob URL.',
      });
    })().catch((err: unknown) => {
      offscreen = undefined;
      throw err;
    }));

  const convertToUrl = async (
    src: string,
    format: Format,
    options: EncodeOptions,
  ): Promise<string> => {
    if (import.meta.env.FIREFOX) return objectUrl(await convertImage(src, format, options));
    await ensureOffscreen();
    const reply: ConvertReply = await browser.runtime.sendMessage({
      type: 'convert',
      src,
      format,
      options,
    } satisfies Message);
    if ('error' in reply) throw new SaveError(reply.error);
    return reply.url;
  };

  const save = async (src: string, format: Format) => {
    try {
      const { askWhereToSave, ...options } = await loadSettings();
      await showBusy();
      await browser.downloads.download({
        url: await convertToUrl(src, format, options),
        filename: fileName(src, format),
        saveAs: askWhereToSave,
      });
      await saved();
    } catch (err) {
      // Firefox rejects when the user closes the Save As dialog. That is not an error.
      if (String(err).includes('canceled by the user')) return clearBadge();
      console.error(err);
      await showError(err instanceof SaveError ? err.key : 'errorGeneric');
    }
  };

  browser.contextMenus.onClicked.addListener((info) => {
    const format = info.menuItemId;
    const src = info.srcUrl;
    if (!isFormat(format) || !src) return;
    // requestSite must come before any await, or the click stops counting as a user gesture.
    requestSite(src).then(
      (granted) => (granted ? save(src, format) : showError('errorPermission')),
      // The browser did not see a user gesture here: ask from a small window with a button.
      () =>
        browser.windows.create({
          url: `${browser.runtime.getURL('/allow.html')}?${new URLSearchParams({ src, format })}`,
          type: 'popup',
          width: 460,
          height: 320,
        }),
    );
  });

  browser.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
    if (msg.type !== 'save' || !isFormat(msg.format)) return; // 'convert' is for the offscreen page
    void save(msg.src, msg.format).then(() => sendResponse());
    return true; // keep the channel open until the download started
  });

  browser.action.onClicked.addListener(() => {
    void clearBadge(); // the settings page still shows the last error
    void browser.runtime.openOptionsPage();
  });

  // e2e builds only: lets scripts/e2e.ts run a save without a real right-click.
  if (import.meta.env.MODE === 'e2e') Object.assign(globalThis, { pixelsave: { save } });
});
