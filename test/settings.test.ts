import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, migrate } from '../src/lib/settings';

describe('migrate', () => {
  it.each([undefined, null, 'x', 42, [], {}])('turns %j into the defaults', (raw) => {
    expect(migrate(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values', () => {
    expect(
      migrate({ schemaVersion: 1, quality: 1, maxKB: 500, maxSide: 1920, askWhereToSave: false }),
    ).toEqual({ quality: 1, maxKB: 500, maxSide: 1920, askWhereToSave: false });
    expect(migrate({ quality: 100 }).quality).toBe(100);
  });

  it.each([0, 101, 50.5, '80', true, NaN, Infinity])('rejects quality %j', (quality) => {
    expect(migrate({ quality }).quality).toBe(DEFAULT_SETTINGS.quality);
  });

  it('settings saved by 0.1.0 get the new limits off', () => {
    expect(migrate({ schemaVersion: 1, quality: 80, askWhereToSave: false })).toEqual({
      quality: 80,
      maxKB: 0,
      maxSide: 0,
      askWhereToSave: false,
    });
  });

  it.each([-1, 1.5, '100', null, 2_000_000])('rejects limit %j', (v) => {
    expect(migrate({ maxKB: v, maxSide: v })).toMatchObject({ maxKB: 0, maxSide: 0 });
  });

  it('rejects a non-boolean askWhereToSave', () => {
    expect(migrate({ askWhereToSave: 'false' }).askWhereToSave).toBe(true);
  });
});
