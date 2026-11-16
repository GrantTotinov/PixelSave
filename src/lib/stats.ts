import type { ErrorKey } from './convert';

/** Local only (storage.local): never synced, never sent anywhere. */
export interface Stats {
  savedCount: number;
  installedAt: number;
  reviewPromptDismissed: boolean;
}

export async function loadStats(): Promise<Stats> {
  const s = await browser.storage.local.get(['savedCount', 'installedAt', 'reviewPromptDismissed']);
  return {
    savedCount: typeof s.savedCount === 'number' ? s.savedCount : 0,
    installedAt: typeof s.installedAt === 'number' ? s.installedAt : Date.now(),
    reviewPromptDismissed: s.reviewPromptDismissed === true,
  };
}

/** Why the last save failed, until the next good save. storage.session: gone when the browser closes. */
export async function loadLastError(): Promise<ErrorKey | undefined> {
  const { lastError } = await browser.storage.session.get('lastError');
  return typeof lastError === 'string' ? (lastError as ErrorKey) : undefined;
}
