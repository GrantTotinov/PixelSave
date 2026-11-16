export interface Settings {
  /** 1-100. Used for JPG and WebP; PNG is lossless. */
  quality: number;
  /** Show the Save As dialog for every image. Off: save straight to the downloads folder. */
  askWhereToSave: boolean;
}

export const SCHEMA_VERSION = 1;
export const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS: Settings = { quality: 92, askWhereToSave: true };

const isQuality = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 100;

/**
 * Turns whatever is in storage (nothing, an older schema, or garbage) into valid settings.
 * When the schema changes, bump SCHEMA_VERSION and convert old shapes here before the field checks.
 */
export function migrate(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    quality: isQuality(s.quality) ? s.quality : DEFAULT_SETTINGS.quality,
    askWhereToSave:
      typeof s.askWhereToSave === 'boolean' ? s.askWhereToSave : DEFAULT_SETTINGS.askWhereToSave,
  };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.sync.get(SETTINGS_KEY);
  return migrate(stored[SETTINGS_KEY]);
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await loadSettings()), ...patch };
  await browser.storage.sync.set({ [SETTINGS_KEY]: { schemaVersion: SCHEMA_VERSION, ...next } });
}
