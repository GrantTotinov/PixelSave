import '../../lib/ui.css';
import { localize, t } from '../../lib/i18n';
import {
  AI_EXPORTER_URL,
  browserName,
  COFFEE_URL,
  PLAINSIGHT_URL,
  REPO_URL,
  reportUrl,
  reviewUrl,
  shouldAskForReview,
  SPONSORS_URL,
  type TargetBrowser,
} from '../../lib/links';
import { loadSettings, saveSettings } from '../../lib/settings';
import { loadLastError, loadStats } from '../../lib/stats';

localize();
const $ = <T extends HTMLElement = HTMLInputElement>(id: string) =>
  document.getElementById(id) as T;
const quality = $('quality');
const qualityValue = $<HTMLOutputElement>('quality-value');
const maxKB = $('max-kb');
const maxSide = $('max-side');
const ask = $('ask');

const [settings, stats, lastError] = await Promise.all([
  loadSettings(),
  loadStats(),
  loadLastError(),
]);
quality.value = qualityValue.value = String(settings.quality);
// 0 means "no limit" and shows as an empty field with a placeholder.
maxKB.value = settings.maxKB ? String(settings.maxKB) : '';
maxSide.value = settings.maxSide ? String(settings.maxSide) : '';
ask.checked = settings.askWhereToSave;

/** A whole number from 1 to the field's max, or 0 for empty or invalid input. */
const limit = (input: HTMLInputElement): number => {
  const n = Math.round(input.valueAsNumber);
  const value = n > 0 ? Math.min(n, Number(input.max)) : 0;
  input.value = value ? String(value) : '';
  return value;
};

quality.addEventListener('input', () => (qualityValue.value = quality.value));
quality.addEventListener('change', () => void saveSettings({ quality: quality.valueAsNumber }));
maxKB.addEventListener('change', () => void saveSettings({ maxKB: limit(maxKB) }));
maxSide.addEventListener('change', () => void saveSettings({ maxSide: limit(maxSide) }));
ask.addEventListener('change', () => void saveSettings({ askWhereToSave: ask.checked }));

if (lastError) {
  const box = $('last-error');
  box.textContent = t(lastError);
  box.hidden = false;
}

const target = import.meta.env.BROWSER as TargetBrowser;
if (shouldAskForReview(stats)) {
  $<HTMLAnchorElement>('review-link').href = reviewUrl(target, browser.runtime.id);
  $('review').hidden = false;
  $('review-dismiss').addEventListener('click', () => {
    $('review').hidden = true;
    void browser.storage.local.set({ reviewPromptDismissed: true });
  });
}
if (stats.savedCount > 0) $('saved-count').textContent = t('savedCount', String(stats.savedCount));

const version = browser.runtime.getManifest().version;
$('version').textContent = t('version', version);
const links: Record<string, string> = {
  coffee: COFFEE_URL,
  sponsor: SPONSORS_URL,
  star: REPO_URL,
  'ai-exporter': AI_EXPORTER_URL,
  plainsight: PLAINSIGHT_URL,
  source: REPO_URL,
  report: reportUrl({
    version,
    browser: browserName(target, navigator.userAgent),
    language: browser.i18n.getUILanguage(),
  }),
};
for (const [id, href] of Object.entries(links)) $<HTMLAnchorElement>(id).href = href;
