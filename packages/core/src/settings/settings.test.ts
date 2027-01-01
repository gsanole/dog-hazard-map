import {
  ALERT_DISTANCE_MAX_FT,
  ALERT_DISTANCE_MIN_FT,
  ALERT_DISTANCE_STEP_FT,
  DEFAULT_SETTINGS,
  parseSettings,
  stepAlertDistance,
} from './settings';

describe('settings defaults (FR-26)', () => {
  it('starts at 100 ft and vibration', () => {
    expect(DEFAULT_SETTINGS).toEqual({ alertDistanceFt: 100, alertType: 'vibration' });
  });
});

describe('stepAlertDistance', () => {
  it('moves in 25 ft steps', () => {
    expect(stepAlertDistance(100, 1)).toBe(125);
    expect(stepAlertDistance(100, -1)).toBe(75);
    expect(ALERT_DISTANCE_STEP_FT).toBe(25);
  });

  it('stops at 50 and 300 ft', () => {
    expect(stepAlertDistance(ALERT_DISTANCE_MIN_FT, -1)).toBe(50);
    expect(stepAlertDistance(ALERT_DISTANCE_MAX_FT, 1)).toBe(300);
  });
});

describe('parseSettings', () => {
  it('reads saved settings back', () => {
    expect(parseSettings('{"alertDistanceFt":200,"alertType":"both"}')).toEqual({ alertDistanceFt: 200, alertType: 'both' });
  });

  it('falls back to the defaults when nothing is saved or it is unreadable', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS);
  });

  it('fixes values outside the dial, or off its steps', () => {
    expect(parseSettings('{"alertDistanceFt":900,"alertType":"sound"}')).toEqual({ alertDistanceFt: 300, alertType: 'sound' });
    expect(parseSettings('{"alertDistanceFt":10}').alertDistanceFt).toBe(50);
    expect(parseSettings('{"alertDistanceFt":110}').alertDistanceFt).toBe(100);
  });

  it('ignores an unknown alert type', () => {
    expect(parseSettings('{"alertType":"siren"}').alertType).toBe('vibration');
  });
});
