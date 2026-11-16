import '../../lib/ui.css';
import { localize } from '../../lib/i18n';
import { loadSettings, saveSettings } from '../../lib/settings';

localize();
const quality = document.getElementById('quality') as HTMLInputElement;
const qualityValue = document.getElementById('quality-value') as HTMLOutputElement;
const ask = document.getElementById('ask') as HTMLInputElement;

const settings = await loadSettings();
quality.value = qualityValue.value = String(settings.quality);
ask.checked = settings.askWhereToSave;

quality.addEventListener('input', () => (qualityValue.value = quality.value));
quality.addEventListener('change', () => void saveSettings({ quality: quality.valueAsNumber }));
ask.addEventListener('change', () => void saveSettings({ askWhereToSave: ask.checked }));
