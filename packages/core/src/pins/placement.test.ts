import { APPROXIMATE_ACCURACY_METERS, MAX_FIX_AGE_MS, choosePinLocation } from './placement';

const now = 1_000_000;
const fix = (ageMs: number, accuracyMeters: number | null = 8) => ({
  latitude: 43,
  longitude: -88,
  accuracyMeters,
  timestamp: now - ageMs,
});
const press = { latitude: 43.5, longitude: -88.5 };

describe('choosePinLocation', () => {
  it('uses your current GPS fix, not where you pressed', () => {
    expect(choosePinLocation({ latest: fix(1_000), press, now })).toEqual({
      latitude: 43,
      longitude: -88,
      accuracyMeters: 8,
      approximate: false,
    });
  });

  it('marks the pin approximate when the fix is worse than 65 ft', () => {
    expect(APPROXIMATE_ACCURACY_METERS).toBeCloseTo(19.8, 1);
    const loc = choosePinLocation({ latest: fix(1_000, 25), press, now });
    expect(loc).toMatchObject({ accuracyMeters: 25, approximate: true });
  });

  it('keeps a fix of exactly 65 ft as normal', () => {
    const loc = choosePinLocation({ latest: fix(1_000, APPROXIMATE_ACCURACY_METERS), press, now });
    expect(loc?.approximate).toBe(false);
  });

  it('marks the pin approximate when the phone gave no accuracy', () => {
    expect(choosePinLocation({ latest: fix(1_000, null), press, now })?.approximate).toBe(true);
  });

  it('still uses a fix up to 60 seconds old', () => {
    expect(choosePinLocation({ latest: fix(MAX_FIX_AGE_MS), press, now })).toMatchObject({ latitude: 43 });
  });

  it('falls back to the press point, marked approximate, when the fix is older than 60 seconds', () => {
    expect(choosePinLocation({ latest: fix(MAX_FIX_AGE_MS + 1), press, now })).toEqual({
      latitude: 43.5,
      longitude: -88.5,
      accuracyMeters: null,
      approximate: true,
    });
  });

  it('falls back to the press point when there is no fix at all', () => {
    expect(choosePinLocation({ latest: null, press, now })).toMatchObject({ latitude: 43.5, approximate: true });
  });

  it('uses an old fix, marked approximate, if there is no press point either', () => {
    expect(choosePinLocation({ latest: fix(10 * 60_000), press: null, now })).toMatchObject({
      latitude: 43,
      approximate: true,
    });
  });

  it('gives up only when there is nothing to go on', () => {
    expect(choosePinLocation({ latest: null, press: null, now })).toBeNull();
  });

  it('a spot picked by hand wins, and counts as exact', () => {
    expect(choosePinLocation({ latest: fix(1_000), press, chosen: { latitude: 2, longitude: 3 }, now })).toEqual({
      latitude: 2,
      longitude: 3,
      accuracyMeters: null,
      approximate: false,
    });
  });
});
