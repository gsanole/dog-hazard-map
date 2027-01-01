import type { Pin } from '../pins/types';
import {
  ALERT_GROUP_MS,
  DEFAULT_ALERT_DISTANCE_FT,
  WATCHED_PIN_LIMIT,
  alertMessage,
  alertRadiusMeters,
  checkPosition,
  distanceMeters,
  feetToMeters,
  initialWalkState,
  noteLog,
  type WalkState,
} from './alerts';

// A north offset in feet, as latitude degrees (1 degree ≈ 364,000 ft).
const HOME = { latitude: 43, longitude: -88 };
const north = (ft: number) => ({ latitude: HOME.latitude + feetToMeters(ft) / 111_320, longitude: HOME.longitude });

const fixAt = (where: { latitude: number; longitude: number }, accuracyFt = 15) => ({
  ...where,
  accuracyMeters: feetToMeters(accuracyFt),
  timestamp: 0,
});

let n = 0;
const pin = (where: { latitude: number; longitude: number }, over: Partial<Pin> = {}): Pin => ({
  id: `p${++n}`,
  categoryId: 'hazard',
  optionId: 'glass',
  ...where,
  accuracyMeters: 5,
  approximate: false,
  createdAt: 0,
  updatedAt: 0,
  expiresAt: null,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
  ...over,
});

/** Walks to each spot in turn, returning every check's result. */
function walk(pins: Pin[], spots: { latitude: number; longitude: number }[], start: WalkState = initialWalkState, dialFt = DEFAULT_ALERT_DISTANCE_FT) {
  let state = start;
  let now = 0;
  const results = [];
  for (const spot of spots) {
    now += 10_000;
    const result = checkPosition({ state, pins, fix: fixAt(spot), dialFt, now });
    state = result.state;
    results.push(result);
  }
  return { state, results };
}

describe('distances', () => {
  it('measures ground distance between two points', () => {
    expect(distanceMeters(HOME, north(100))).toBeCloseTo(feetToMeters(100), 0);
  });
});

describe('alert radius', () => {
  it('uses the dial for ordinary pins', () => {
    expect(alertRadiusMeters(pin(HOME), 100)).toBeCloseTo(feetToMeters(100));
  });

  it('gives aggressive animals 1x, 2x and 3x the dial for orange, red and purple (AC-A2)', () => {
    const aggressive = (level: number) => pin(HOME, { optionId: 'aggressive-animal', aggressionLevel: level });
    expect(alertRadiusMeters(aggressive(1), 100)).toBeCloseTo(feetToMeters(100));
    expect(alertRadiusMeters(aggressive(3), 100)).toBeCloseTo(feetToMeters(100));
    expect(alertRadiusMeters(aggressive(4), 100)).toBeCloseTo(feetToMeters(200));
    expect(alertRadiusMeters(aggressive(6.5), 100)).toBeCloseTo(feetToMeters(200));
    expect(alertRadiusMeters(aggressive(7), 100)).toBeCloseTo(feetToMeters(300));
  });
});

describe('checkPosition', () => {
  it('alerts once at 95 ft, not at 110 ft, with the dial at 100 ft (AC-A1)', () => {
    const glass = pin(HOME);
    const { results } = walk([glass], [north(110), north(95), north(80)]);

    expect(results.map((r) => r.entered.map((p) => p.id))).toEqual([[], [glass.id], []]);
  });

  it('a red aggressive animal alerts from 200 ft away', () => {
    const dog = pin(HOME, { optionId: 'aggressive-animal', aggressionLevel: 5 });
    const { results } = walk([dog], [north(250), north(190)]);

    expect(results[1].entered).toEqual([dog]);
  });

  it('uses a new aggression level on the next check (AC-A3)', () => {
    const orange = pin(HOME, { optionId: 'aggressive-animal', aggressionLevel: 2 });
    const first = checkPosition({ state: initialWalkState, pins: [orange], fix: fixAt(north(150)), dialFt: 100, now: 0 });
    expect(first.entered).toEqual([]);

    const red = { ...orange, aggressionLevel: 5 };
    const second = checkPosition({ state: first.state, pins: [red], fix: fixAt(north(150)), dialFt: 100, now: 10_000 });
    expect(second.entered).toEqual([red]);
  });

  it('never alerts for ghosts, cleared or deleted pins (AC-A4)', () => {
    const pins = [pin(HOME, { state: 'ghost' }), pin(HOME, { state: 'cleared' }), pin(HOME, { deleted: true })];
    const { results } = walk(pins, [north(200), north(10)]);

    expect(results[1].entered).toEqual([]);
  });

  it('does not alert again until you go past 1.5x the radius and come back (AC-A5)', () => {
    const glass = pin(HOME);
    const { results } = walk([glass], [north(90), north(50), north(120), north(90), north(160), north(90)]);

    expect(results.map((r) => r.entered.length)).toEqual([1, 0, 0, 0, 0, 1]);
  });

  it('skips a reading less accurate than 65 ft (AC-A7)', () => {
    const glass = pin(HOME);
    const result = checkPosition({ state: initialWalkState, pins: [glass], fix: fixAt(north(50), 80), dialFt: 100, now: 0 });

    expect(result.skipped).toBe(true);
    expect(result.entered).toEqual([]);
    expect(result.state).toBe(initialWalkState);
  });

  it('skips a reading with no accuracy at all', () => {
    const result = checkPosition({
      state: initialWalkState,
      pins: [pin(HOME)],
      fix: { ...north(50), accuracyMeters: null, timestamp: 0 },
      dialFt: 100,
      now: 0,
    });
    expect(result.skipped).toBe(true);
  });

  it(`only watches the ${WATCHED_PIN_LIMIT} nearest pins (AC-A8)`, () => {
    // 25 pins in a line north of home, 10 ft apart, starting 10 ft out.
    const line = Array.from({ length: 25 }, (_, i) => pin(north(10 + i * 10)));
    const result = checkPosition({ state: initialWalkState, pins: line, fix: fixAt(HOME), dialFt: 300, now: 0 });

    expect(result.watched).toHaveLength(WATCHED_PIN_LIMIT);
    expect(result.entered).toHaveLength(WATCHED_PIN_LIMIT);
    expect(result.entered.map((p) => p.id)).not.toContain(line[24].id);
  });
});

describe('grouping alerts (AC-A6)', () => {
  it('buzzes once for several pins coming into range within 5 seconds, and counts them all', () => {
    const a = pin(north(500));
    const b = pin(north(520));
    let state = initialWalkState;

    const first = checkPosition({ state, pins: [a, b], fix: fixAt(north(410)), dialFt: 100, now: 0 });
    state = first.state;
    expect(first.buzz).toBe(true);
    expect(first.alert?.pinIds).toEqual([a.id]);

    const second = checkPosition({ state, pins: [a, b], fix: fixAt(north(430)), dialFt: 100, now: ALERT_GROUP_MS - 1 });
    expect(second.buzz).toBe(false);
    expect(second.alert?.pinIds).toEqual([a.id, b.id]);
  });

  it('buzzes again for a pin after the 5 seconds are up', () => {
    const a = pin(north(500));
    const b = pin(north(700));
    const first = checkPosition({ state: initialWalkState, pins: [a, b], fix: fixAt(north(410)), dialFt: 100, now: 0 });

    const later = checkPosition({ state: first.state, pins: [a, b], fix: fixAt(north(610)), dialFt: 100, now: ALERT_GROUP_MS + 1 });

    expect(later.buzz).toBe(true);
    expect(later.alert?.pinIds).toEqual([b.id]);
  });
});

describe('alertMessage', () => {
  it('names a single hazard', () => {
    expect(alertMessage([pin(HOME)])).toBe('Heads up: Glass ahead');
  });

  it('counts several', () => {
    expect(alertMessage([pin(HOME), pin(HOME, { categoryId: 'found', optionId: 'poop' })])).toBe('Heads up: 2 spots ahead');
  });
});

describe('ghost passes in walk mode (AC-G3, AC-G5, AC-G6)', () => {
  const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
  const ghost = (over: Partial<Pin> = {}) => pin(HOME, { state: 'ghost', ghostStrength: 3, ...over });

  function pass(g: Pin, start: WalkState = initialWalkState, at = NOON, logNear = false) {
    let state = start;
    const changed: Pin[] = [];
    let current = g;
    const spots = [north(300), north(80), north(200)];
    spots.forEach((s, i) => {
      if (logNear && i === 2) state = noteLog(state, north(20));
      const r = checkPosition({ state, pins: [current], fix: fixAt(s), dialFt: 100, now: at + i * 60_000 });
      state = r.state;
      for (const p of r.changedPins) {
        changed.push(p);
        current = p;
      }
    });
    return { state, changed, current };
  }

  it('an ignored pass lowers the ghost’s strength by 1, and never alerts', () => {
    const { changed } = pass(ghost());
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatchObject({ ghostStrength: 2, lastGhostPassAt: NOON + 2 * 60_000 });
  });

  it('just coming near a ghost is not a pass until you leave beyond 1.5x', () => {
    const r = checkPosition({ state: initialWalkState, pins: [ghost()], fix: fixAt(north(80)), dialFt: 100, now: NOON });
    expect(r.changedPins).toEqual([]);
    expect(r.entered).toEqual([]);
  });

  it('a second pass the same day does not count', () => {
    const { changed } = pass(ghost({ lastGhostPassAt: NOON - 60 * 60_000 }));
    expect(changed).toEqual([]);
  });

  it('a pass the next day counts again', () => {
    const { changed } = pass(ghost({ lastGhostPassAt: NOON - 24 * 60 * 60_000 }));
    expect(changed[0].ghostStrength).toBe(2);
  });

  it('at strength 0 the ghost is removed', () => {
    const { changed } = pass(ghost({ ghostStrength: 1 }));
    expect(changed[0]).toMatchObject({ ghostStrength: 0, state: 'cleared' });
  });

  it('a log within 75 ft during the pass means it was not ignored', () => {
    const { changed } = pass(ghost(), initialWalkState, NOON, true);
    expect(changed).toEqual([]);
  });
});
