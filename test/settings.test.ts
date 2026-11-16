import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, migrate } from '../src/lib/settings';

describe('migrate', () => {
  it.each([undefined, null, 'x', 42, [], {}])('turns %j into the defaults', (raw) => {
    expect(migrate(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values', () => {
    expect(migrate({ schemaVersion: 1, quality: 1, askWhereToSave: false })).toEqual({
      quality: 1,
      askWhereToSave: false,
    });
    expect(migrate({ quality: 100 }).quality).toBe(100);
  });

  it.each([0, 101, 50.5, '80', true, NaN, Infinity])('rejects quality %j', (quality) => {
    expect(migrate({ quality }).quality).toBe(DEFAULT_SETTINGS.quality);
  });

  it('rejects a non-boolean askWhereToSave', () => {
    expect(migrate({ askWhereToSave: 'false' }).askWhereToSave).toBe(true);
  });
});
