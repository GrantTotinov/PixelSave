export interface EncodeOptions {
  /** 1-100. Used for JPG, WebP and AVIF; PNG is lossless. */
  quality: number;
  /** Largest file size in KB for JPG, WebP and AVIF (quality goes down to fit). 0: no limit. */
  maxKB: number;
  /** Longest side in pixels; larger images are scaled down. 0: keep the original size. */
  maxSide: number;
}

export interface Settings extends EncodeOptions {
  /** Show the Save As dialog for every image. Off: save straight to the downloads folder. */
  askWhereToSave: boolean;
}

export const SCHEMA_VERSION = 1;
export const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS: Settings = {
  quality: 92,
  maxKB: 0,
  maxSide: 0,
  askWhereToSave: true,
};

const intIn = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/**
 * Turns whatever is in storage (nothing, an older schema, or garbage) into valid settings.
 * When the schema changes, bump SCHEMA_VERSION and convert old shapes here before the field checks.
 */
export function migrate(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    quality: intIn(s.quality, 1, 100) ? s.quality : d.quality,
    // Added after 0.1.0 without a schema bump: a missing field simply takes its default.
    maxKB: intIn(s.maxKB, 0, 1_000_000) ? s.maxKB : d.maxKB,
    maxSide: intIn(s.maxSide, 0, 100_000) ? s.maxSide : d.maxSide,
    askWhereToSave: typeof s.askWhereToSave === 'boolean' ? s.askWhereToSave : d.askWhereToSave,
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
