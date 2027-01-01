import { feetToMeters } from '../alerts/alerts';
import { advancePin } from './lifecycle';
import type { Pin } from './types';
import {
  AGGRESSION_DECAY_EVERY_MS,
  AGGRESSION_MAX,
  aggressionBand,
  applyBehavior,
  reportAggression,
  sameLocalDay,
} from './aggression';

const DAY = 24 * 60 * 60 * 1000;
// Noon on a fixed day, local time, so "same day" checks don't straddle midnight.
const T0 = new Date(2026, 5, 15, 12, 0, 0).getTime();
const HOME = { latitude: 43, longitude: -88 };
const north = (ft: number) => ({ latitude: HOME.latitude + feetToMeters(ft) / 111_320, longitude: HOME.longitude });
const spot = (ft: number) => ({ ...north(ft), accuracyMeters: 5, approximate: false });

const aggressive = (over: Partial<Pin> = {}): Pin => ({
  id: 'dog-1',
  categoryId: 'hazard',
  optionId: 'aggressive-animal',
  ...HOME,
  accuracyMeters: 5,
  approximate: false,
  createdAt: T0,
  updatedAt: T0,
  expiresAt: null,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: 1,
  lastReportAt: T0,
  aggressionDecayFrom: T0,
  photoPath: null,
  deleted: false,
  ...over,
});

describe('reporting an aggressive animal', () => {
  it('the first report makes a new orange pin at level 1 (AC-K1)', () => {
    const result = reportAggression({ pins: [], location: spot(0), id: 'new', now: T0 });

    expect(result.kind).toBe('new');
    expect(result.pin).toMatchObject({ id: 'new', optionId: 'aggressive-animal', aggressionLevel: 1, lastReportAt: T0 });
    expect(aggressionBand(1)).toBe('orange');
  });

  it('a report within 75 ft raises that pin instead of making a new one (AC-K6)', () => {
    const dog = aggressive();
    const result = reportAggression({ pins: [dog], location: spot(60), id: 'new', now: T0 + DAY });

    expect(result.kind).toBe('raised');
    expect(result.pin).toMatchObject({ id: 'dog-1', aggressionLevel: 2, lastReportAt: T0 + DAY, aggressionDecayFrom: T0 + DAY });
    expect(result.kind === 'raised' && result.previous).toBe(dog);
  });

  it('a report further than 75 ft away makes its own pin', () => {
    const result = reportAggression({ pins: [aggressive()], location: spot(90), id: 'new', now: T0 + DAY });
    expect(result.kind).toBe('new');
  });

  it('a second report on the same day does not change the level (AC-K7)', () => {
    const dog = aggressive();
    const result = reportAggression({ pins: [dog], location: spot(10), id: 'new', now: T0 + 60_000 });

    expect(result.kind).toBe('already-today');
    expect(result.pin).toBe(dog);
  });

  it(`caps at ${AGGRESSION_MAX}, turning red at 4 and purple at 7 (AC-K2)`, () => {
    const result = reportAggression({ pins: [aggressive({ aggressionLevel: 9 })], location: spot(0), id: 'x', now: T0 + DAY });
    expect(result.pin.aggressionLevel).toBe(9);
    expect([3, 4, 6, 7, 9].map(aggressionBand)).toEqual(['orange', 'red', 'red', 'purple', 'purple']);
  });

  it('a report at an aggressive ghost brings it back at level 1', () => {
    const ghost = aggressive({ state: 'ghost', ghostStrength: 2, aggressionLevel: 0 });
    const result = reportAggression({ pins: [ghost], location: spot(20), id: 'x', now: T0 + 40 * DAY });

    expect(result.kind).toBe('raised');
    expect(result.pin).toMatchObject({ id: 'dog-1', state: 'live', aggressionLevel: 1, ghostStrength: null });
  });

  it('ignores other kinds of pins nearby', () => {
    const glass = aggressive({ id: 'glass', optionId: 'glass', aggressionLevel: null });
    expect(reportAggression({ pins: [glass], location: spot(0), id: 'x', now: T0 }).kind).toBe('new');
  });
});

describe('aggression decay', () => {
  it('drops 0.5 after 2 weeks without a report (AC-K3)', () => {
    const dog = aggressive({ aggressionLevel: 3 });
    expect(advancePin(dog, T0 + AGGRESSION_DECAY_EVERY_MS - 1)).toBe(dog);
    expect(advancePin(dog, T0 + AGGRESSION_DECAY_EVERY_MS)).toMatchObject({
      aggressionLevel: 2.5,
      aggressionDecayFrom: T0 + AGGRESSION_DECAY_EVERY_MS,
    });
  });

  it('catches up on several missed steps at once', () => {
    const dog = aggressive({ aggressionLevel: 3 });
    expect(advancePin(dog, T0 + 3 * AGGRESSION_DECAY_EVERY_MS + DAY).aggressionLevel).toBe(1.5);
  });

  it('becomes a ghost at level 0 (AC-K4)', () => {
    const dog = aggressive({ aggressionLevel: 1 });
    expect(advancePin(dog, T0 + 2 * AGGRESSION_DECAY_EVERY_MS)).toMatchObject({ aggressionLevel: 0, state: 'ghost', ghostStrength: 3 });
  });

  it('a new report restarts the decay clock (AC-K5)', () => {
    const dog = aggressive({ aggressionLevel: 3 });
    const { pin } = reportAggression({ pins: [dog], location: spot(0), id: 'x', now: T0 + 13 * DAY });

    expect(advancePin(pin, T0 + 20 * DAY).aggressionLevel).toBe(4);
    expect(advancePin(pin, T0 + 27 * DAY).aggressionLevel).toBe(3.5);
  });
});

describe('behaviors at a pin (AC-B4, AC-B5, AC-G4)', () => {
  const glass = (over: Partial<Pin> = {}): Pin =>
    aggressive({ id: 'glass', optionId: 'glass', aggressionLevel: null, lastReportAt: null, aggressionDecayFrom: null, expiresAt: T0 + 14 * DAY, ...over });
  const log = (optionId: string, ft: number) => ({ id: 'log', optionId, ...spot(ft), createdAt: T0 + DAY, updatedAt: T0 + DAY, deleted: false });

  it('a counting behavior within 75 ft restarts the live pin’s expiry', () => {
    const result = applyBehavior({ pins: [glass()], log: log('sniffed-hard', 50), now: T0 + DAY });
    expect(result?.pin).toMatchObject({ id: 'glass', expiresAt: T0 + DAY + 14 * DAY, updatedAt: T0 + DAY });
  });

  it('revives a ghost as a live pin with a fresh expiry', () => {
    const result = applyBehavior({ pins: [glass({ state: 'ghost', ghostStrength: 1 })], log: log('ate-or-chewed', 30), now: T0 + DAY });
    expect(result?.pin).toMatchObject({ state: 'live', ghostStrength: null, expiresAt: T0 + 15 * DAY });
  });

  it('picks the nearest pin when several are close', () => {
    const far = glass({ id: 'far', ...north(70) });
    const near = glass({ id: 'near', ...north(20) });
    expect(applyBehavior({ pins: [far, near], log: log('rolled', 0), now: T0 + DAY })?.pin.id).toBe('near');
  });

  it('"Did his business" changes nothing', () => {
    expect(applyBehavior({ pins: [glass()], log: log('business', 10), now: T0 + DAY })).toBeNull();
  });

  it('does nothing beyond 75 ft, or for cleared and deleted pins', () => {
    expect(applyBehavior({ pins: [glass()], log: log('pulled', 90), now: T0 + DAY })).toBeNull();
    expect(applyBehavior({ pins: [glass({ state: 'cleared' }), glass({ id: 'd', deleted: true })], log: log('pulled', 5), now: T0 + DAY })).toBeNull();
  });

  it('leaves an aggressive pin’s level alone: only reports change it', () => {
    expect(applyBehavior({ pins: [aggressive({ aggressionLevel: 3 })], log: log('reacted', 5), now: T0 + DAY })).toBeNull();
  });
});

describe('sameLocalDay', () => {
  it('compares calendar days on the phone', () => {
    expect(sameLocalDay(T0, T0 + 6 * 60 * 60 * 1000)).toBe(true);
    expect(sameLocalDay(T0, T0 + 13 * 60 * 60 * 1000)).toBe(false);
    expect(sameLocalDay(null, T0)).toBe(false);
  });
});
