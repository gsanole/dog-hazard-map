import { FINDING_LOCATION_AFTER_MS, GPS_PAUSE_AFTER_MS, gpsPaused, isUsableFix, showFindingLocation } from './signal';

const good = { latitude: 43, longitude: -88, accuracyMeters: 8, timestamp: 0 };
const rough = { ...good, accuracyMeters: 200 };

describe('isUsableFix', () => {
  it('uses readings within 65 ft, and never ones with no accuracy', () => {
    expect(isUsableFix(good)).toBe(true);
    expect(isUsableFix(rough)).toBe(false);
    expect(isUsableFix({ ...good, accuracyMeters: null })).toBe(false);
  });
});

describe('gpsPaused (walk mode)', () => {
  it('never pauses while the latest reading is good, however old (standing still)', () => {
    expect(gpsPaused({ latest: good, lastUsableAt: 0, walkingSince: 0, now: 10 * GPS_PAUSE_AFTER_MS })).toBe(false);
  });

  it('pauses once readings have been too rough for 30 seconds', () => {
    expect(gpsPaused({ latest: rough, lastUsableAt: 1000, walkingSince: 0, now: 1000 + GPS_PAUSE_AFTER_MS - 1 })).toBe(false);
    expect(gpsPaused({ latest: rough, lastUsableAt: 1000, walkingSince: 0, now: 1000 + GPS_PAUSE_AFTER_MS })).toBe(true);
  });

  it('counts from the start of the walk if there was never a good reading', () => {
    expect(gpsPaused({ latest: null, lastUsableAt: null, walkingSince: 5000, now: 5000 + GPS_PAUSE_AFTER_MS })).toBe(true);
    expect(gpsPaused({ latest: null, lastUsableAt: null, walkingSince: 5000, now: 5000 + 1000 })).toBe(false);
  });
});

describe('showFindingLocation', () => {
  it('shows after 15 seconds with location allowed but no live fix', () => {
    expect(showFindingLocation({ allowedAt: 0, hasLiveFix: false, now: FINDING_LOCATION_AFTER_MS - 1 })).toBe(false);
    expect(showFindingLocation({ allowedAt: 0, hasLiveFix: false, now: FINDING_LOCATION_AFTER_MS })).toBe(true);
  });

  it('never shows once there is a fix, or without location allowed', () => {
    expect(showFindingLocation({ allowedAt: 0, hasLiveFix: true, now: 99_999 })).toBe(false);
    expect(showFindingLocation({ allowedAt: null, hasLiveFix: false, now: 99_999 })).toBe(false);
  });
});
