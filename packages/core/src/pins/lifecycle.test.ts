import {
  CLEAR_ERASE_WINDOW_MS,
  GHOST_START_STRENGTH,
  advancePin,
  advancePins,
  clearPin,
  expiryFor,
  expiryLabel,
} from './lifecycle';
import type { Pin } from './types';

const DAY = 24 * 60 * 60 * 1000;
const t0 = 1_767_000_000_000;

function livePin(overrides: Partial<Pin> = {}): Pin {
  return {
    id: 'p1',
    categoryId: 'hazard',
    optionId: 'glass',
    latitude: 43,
    longitude: -88,
    accuracyMeters: 5,
    approximate: false,
    createdAt: t0,
    updatedAt: t0,
    expiresAt: t0 + 14 * DAY,
    state: 'live',
    ghostStrength: null,
    lastGhostPassAt: null,
    aggressionLevel: null,
    lastReportAt: null,
    aggressionDecayFrom: null,
    photoPath: null,
    deleted: false,
    ...overrides,
  };
}

describe('expiryFor: how long each kind of pin stays live', () => {
  it.each([
    ['found', 'food-scraps', 3],
    ['found', 'poop', 3],
    ['found', 'dead-animal', 7],
    ['found', 'wildlife', 30],
    ['hazard', 'glass', 14],
    ['hazard', 'chemicals', 14],
    ['hazard', 'unknown-substance', 7],
  ] as const)('%s › %s lasts %i days', (categoryId, optionId, days) => {
    expect(expiryFor(categoryId, optionId, t0)).toBe(t0 + days * DAY);
  });

  it('gives aggressive animals no fixed expiry; their level decides', () => {
    expect(expiryFor('hazard', 'aggressive-animal', t0)).toBeNull();
  });
});

describe('expiryLabel', () => {
  it('says how long a pin lasts in plain words', () => {
    expect(expiryLabel('found', 'poop')).toBe('3 days');
    expect(expiryLabel('found', 'dead-animal')).toBe('1 week');
    expect(expiryLabel('hazard', 'glass')).toBe('2 weeks');
    expect(expiryLabel('found', 'wildlife')).toBe('1 month');
  });

  it('has nothing to say for pins without a fixed expiry', () => {
    expect(expiryLabel('hazard', 'aggressive-animal')).toBeNull();
  });
});

describe('advancePin: a live pin becomes a ghost when it expires', () => {
  it('stays live before its expiry', () => {
    const pin = livePin();
    expect(advancePin(pin, t0 + 14 * DAY - 1)).toBe(pin);
  });

  it('turns into a ghost at its expiry, in the same place', () => {
    const ghost = advancePin(livePin(), t0 + 14 * DAY);
    expect(ghost).toMatchObject({
      id: 'p1',
      latitude: 43,
      longitude: -88,
      categoryId: 'hazard',
      optionId: 'glass',
      state: 'ghost',
      ghostStrength: GHOST_START_STRENGTH,
      updatedAt: t0 + 14 * DAY,
    });
  });

  it('starts ghosts at strength 3', () => {
    expect(GHOST_START_STRENGTH).toBe(3);
  });

  it('leaves pins without an expiry alone', () => {
    const pin = livePin({ optionId: 'aggressive-animal', expiresAt: null, aggressionLevel: 1 });
    expect(advancePin(pin, t0 + 365 * DAY)).toBe(pin);
  });

  it('leaves ghosts and deleted pins alone', () => {
    const ghost = livePin({ state: 'ghost', ghostStrength: 2 });
    const deleted = livePin({ deleted: true });
    expect(advancePin(ghost, t0 + 100 * DAY)).toBe(ghost);
    expect(advancePin(deleted, t0 + 100 * DAY)).toBe(deleted);
  });
});

describe('advancePins', () => {
  it('returns every pin, and separately the ones that changed', () => {
    const fresh = livePin({ id: 'a', expiresAt: t0 + 10 * DAY });
    const old = livePin({ id: 'b', expiresAt: t0 + 1 * DAY });
    const { pins, changed } = advancePins([fresh, old], t0 + 2 * DAY);

    expect(pins.map((p) => [p.id, p.state])).toEqual([
      ['a', 'live'],
      ['b', 'ghost'],
    ]);
    expect(changed.map((p) => p.id)).toEqual(['b']);
  });
});

describe('clearPin', () => {
  it('erases a pin cleared within 10 minutes of being made, leaving no ghost', () => {
    expect(CLEAR_ERASE_WINDOW_MS).toBe(10 * 60 * 1000);
    expect(clearPin(livePin(), t0 + CLEAR_ERASE_WINDOW_MS)).toEqual({ kind: 'erase', id: 'p1' });
  });

  it('turns a pin cleared later into a ghost', () => {
    const result = clearPin(livePin(), t0 + CLEAR_ERASE_WINDOW_MS + 1);
    expect(result.kind).toBe('update');
    expect(result.kind === 'update' && result.pin).toMatchObject({
      state: 'ghost',
      ghostStrength: GHOST_START_STRENGTH,
      updatedAt: t0 + CLEAR_ERASE_WINDOW_MS + 1,
    });
  });

  it('marks a ghost as cleared, so it leaves the map', () => {
    const result = clearPin(livePin({ state: 'ghost', ghostStrength: 2 }), t0 + 30 * DAY);
    expect(result.kind === 'update' && result.pin).toMatchObject({ state: 'cleared', updatedAt: t0 + 30 * DAY });
  });
});
