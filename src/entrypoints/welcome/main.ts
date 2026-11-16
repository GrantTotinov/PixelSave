import '../../lib/ui.css';
import { localize } from '../../lib/i18n';

localize();
document
  .getElementById('settings')!
  .addEventListener('click', () => void browser.runtime.openOptionsPage());
