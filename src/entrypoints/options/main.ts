import '../../lib/ui.css';
import { localize } from '../../lib/i18n';
import { loadSettings, saveSettings } from '../../lib/settings';

localize();
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const quality = $('quality');
const qualityValue = document.getElementById('quality-value') as HTMLOutputElement;
const maxKB = $('max-kb');
const maxSide = $('max-side');
const ask = $('ask');

const settings = await loadSettings();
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
