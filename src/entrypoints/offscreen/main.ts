// Chrome and Edge only. Converts images for the service worker, which has no
// URL.createObjectURL and cannot download data: URLs over 2 MB.
import { convertImage, objectUrl, SaveError } from '../../lib/convert';
import type { ConvertReply, Message } from '../../lib/messages';

browser.runtime.onMessage.addListener((msg: Message, _sender, sendResponse) => {
  if (msg.type !== 'convert') return; // 'save' is for the background
  convertImage(msg.src, msg.format, msg.quality).then(
    (blob) => sendResponse({ url: objectUrl(blob) } satisfies ConvertReply),
    (err: unknown) => {
      console.error(err);
      sendResponse({
        error: err instanceof SaveError ? err.key : 'errorGeneric',
      } satisfies ConvertReply);
    },
  );
  return true;
});
