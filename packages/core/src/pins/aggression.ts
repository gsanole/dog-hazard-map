import { distanceMeters, feetToMeters } from '../alerts/alerts';
import { AGGRESSION_DECAY_EVERY_MS, expiryFor } from './lifecycle';
import { sameLocalDay } from './sameLocalDay';
import type { BehaviorLog, Pin, PinLocation } from './types';

export { AGGRESSION_DECAY_EVERY_MS };

/** The highest aggression level (FR-17). */
export const AGGRESSION_MAX = 9;
/** A report or behavior this close to a pin counts toward that pin (AC-K6, AC-B4). */
export const NEARBY_FT = 75;
/** Behaviors that say "something's here": they refresh or revive the nearest pin. */
export const COUNTING_BEHAVIORS = ['ate-or-chewed', 'sniffed-hard', 'rolled', 'pulled', 'reacted'] as const;

export type AggressionBand = 'orange' | 'red' | 'purple';

/** orange 0–3, red 4–6, purple 7–9 (FR-17). */
export function aggressionBand(level: number): AggressionBand {
  if (level >= 7) return 'purple';
  if (level >= 4) return 'red';
  return 'orange';
}

export { sameLocalDay };

/** The nearest pin within 75 ft that `accept` allows, or null. */
function nearest(pins: Pin[], where: { latitude: number; longitude: number }, accept: (p: Pin) => boolean) {
  let best: { pin: Pin; d: number } | null = null;
  for (const pin of pins) {
    if (pin.deleted || !accept(pin)) continue;
    const d = distanceMeters(where, pin);
    if (d <= feetToMeters(NEARBY_FT) && (!best || d < best.d)) best = { pin, d };
  }
  return best?.pin ?? null;
}

export type AggressionReport =
  | { kind: 'new'; pin: Pin }
  | { kind: 'raised'; pin: Pin; previous: Pin }
  | { kind: 'already-today'; pin: Pin };

/**
 * Someone reports an aggressive animal. Within 75 ft of an existing aggressive
 * pin (live or ghost) it counts toward that pin: +1, capped at 9, once per day,
 * and the decay clock restarts. Otherwise it's a new pin at level 1.
 */
export function reportAggression({
  pins,
  location,
  id,
  now,
}: {
  pins: Pin[];
  location: PinLocation;
  id: string;
  now: number;
}): AggressionReport {
  const existing = nearest(
    pins,
    location,
    (p) => p.optionId === 'aggressive-animal' && p.aggressionLevel !== null && p.state !== 'cleared',
  );
  if (!existing) {
    return {
      kind: 'new',
      pin: {
        id,
        categoryId: 'hazard',
        optionId: 'aggressive-animal',
        latitude: location.latitude,
        longitude: location.longitude,
        accuracyMeters: location.accuracyMeters,
        approximate: location.approximate,
        createdAt: now,
        updatedAt: now,
        expiresAt: null,
        state: 'live',
        ghostStrength: null,
        lastGhostPassAt: null,
        aggressionLevel: 1,
        lastReportAt: now,
        aggressionDecayFrom: now,
        photoPath: null,
        deleted: false,
      },
    };
  }
  if (sameLocalDay(existing.lastReportAt, now)) return { kind: 'already-today', pin: existing };

  const wasGhost = existing.state === 'ghost';
  const level = wasGhost ? 1 : Math.min(AGGRESSION_MAX, (existing.aggressionLevel ?? 0) + 1);
  return {
    kind: 'raised',
    previous: existing,
    pin: {
      ...existing,
      state: 'live',
      ghostStrength: null,
      lastGhostPassAt: null,
      aggressionLevel: level,
      lastReportAt: now,
      aggressionDecayFrom: now,
      updatedAt: now,
    },
  };
}

/**
 * A logged behavior. A counting one within 75 ft restarts the nearest live
 * pin's expiry or revives the nearest ghost (AC-B4, AC-G4). "Did his business"
 * changes nothing (AC-B5), and aggression levels only move with reports.
 */
export function applyBehavior({
  pins,
  log,
  now,
}: {
  pins: Pin[];
  log: BehaviorLog;
  now: number;
}): { pin: Pin; previous: Pin } | null {
  if (!(COUNTING_BEHAVIORS as readonly string[]).includes(log.optionId)) return null;
  const target = nearest(pins, log, (p) => p.state === 'live' || p.state === 'ghost');
  if (!target) return null;
  if (target.state === 'live' && target.aggressionLevel !== null) return null;

  const fresh = expiryFor(target.categoryId, target.optionId, now);
  if (target.state === 'ghost') {
    const revived =
      target.aggressionLevel !== null
        ? { aggressionLevel: 1, lastReportAt: now, aggressionDecayFrom: now }
        : {};
    return {
      previous: target,
      pin: { ...target, ...revived, state: 'live', ghostStrength: null, lastGhostPassAt: null, expiresAt: fresh, updatedAt: now },
    };
  }
  return { previous: target, pin: { ...target, expiresAt: fresh, updatedAt: now } };
}
