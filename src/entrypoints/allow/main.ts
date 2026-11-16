// Fallback when the browser does not count the menu click as a user gesture:
// a real button click lets PixelSave ask for access to the image's site.
import '../../lib/ui.css';
import { isFormat } from '../../lib/formats';
import { localize, t } from '../../lib/i18n';
import type { Message } from '../../lib/messages';
import { requestSite, sitePattern } from '../../lib/site';

localize();
const params = new URLSearchParams(location.search);
const src = params.get('src') ?? '';
const format = params.get('format');

if (!sitePattern(src) || !isFormat(format)) {
  window.close();
} else {
  document.getElementById('text')!.textContent = t('allowText', new URL(src).hostname);
  document.getElementById('cancel')!.addEventListener('click', () => window.close());
  document.getElementById('allow')!.addEventListener('click', async () => {
    // Denied: stay open, the user can try again or close the window.
    if (!(await requestSite(src))) return;
    await browser.runtime.sendMessage({ type: 'save', src, format } satisfies Message);
    window.close();
  });
}
