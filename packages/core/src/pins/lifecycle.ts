import type { CategoryId } from '../radial/catalog';
import type { Pin } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every new ghost starts here; each ignored pass takes one away. */
export const GHOST_START_STRENGTH = 3;
/** A pin cleared this soon after it was made is erased, not ghosted. */
export const CLEAR_ERASE_WINDOW_MS = 10 * 60 * 1000;

/** Days each option stays live. Missing means no fixed expiry. */
const LIVE_DAYS: Record<string, number> = {
  'found/food-scraps': 3,
  'found/poop': 3,
  'found/dead-animal': 7,
  'found/wildlife': 30,
  'hazard/glass': 14,
  'hazard/chemicals': 14,
  'hazard/unknown-substance': 7,
  // hazard/aggressive-animal: none; the aggression level decides when it fades.
};

/** When a pin made at `from` should turn into a ghost, or null if it has no fixed expiry. */
export function expiryFor(categoryId: CategoryId, optionId: string, from: number): number | null {
  const days = LIVE_DAYS[`${categoryId}/${optionId}`];
  return days === undefined ? null : from + days * DAY_MS;
}

/** How long a pin stays live, in plain words, or null if it has no fixed expiry. */
export function expiryLabel(categoryId: CategoryId, optionId: string): string | null {
  const days = LIVE_DAYS[`${categoryId}/${optionId}`];
  if (days === undefined) return null;
  if (days === 30) return '1 month';
  if (days % 7 === 0) return days === 7 ? '1 week' : `${days / 7} weeks`;
  return days === 1 ? '1 day' : `${days} days`;
}

/** Aggression levels drop by this much for each quiet stretch (AC-K3). */
export const AGGRESSION_DECAY_STEP = 0.5;
/** The quiet stretch: 2 weeks with no counted report. */
export const AGGRESSION_DECAY_EVERY_MS = 14 * DAY_MS;

/**
 * Moves a pin on with time. A live pin past its expiry becomes a ghost. An
 * aggressive animal's level steps down 0.5 per 2 quiet weeks and it becomes a
 * ghost at 0. Anything else comes back unchanged (same object).
 */
export function advancePin(pin: Pin, now: number): Pin {
  if (pin.deleted || pin.state !== 'live') return pin;
  if (pin.aggressionLevel !== null && pin.aggressionDecayFrom !== null) return decay(pin, now);
  if (pin.expiresAt === null || now < pin.expiresAt) return pin;
  return toGhost(pin, now);
}

function decay(pin: Pin, now: number): Pin {
  const from = pin.aggressionDecayFrom as number;
  const steps = Math.floor((now - from) / AGGRESSION_DECAY_EVERY_MS);
  if (steps <= 0) return pin;
  const level = Math.max(0, (pin.aggressionLevel as number) - steps * AGGRESSION_DECAY_STEP);
  const stepped = { ...pin, aggressionLevel: level, aggressionDecayFrom: from + steps * AGGRESSION_DECAY_EVERY_MS, updatedAt: now };
  return level === 0 ? toGhost(stepped, now) : stepped;
}

/** Advances every pin; `changed` lists only the ones that need saving. */
export function advancePins(pins: Pin[], now: number): { pins: Pin[]; changed: Pin[] } {
  const changed: Pin[] = [];
  const next = pins.map((pin) => {
    const advanced = advancePin(pin, now);
    if (advanced !== pin) changed.push(advanced);
    return advanced;
  });
  return { pins: next, changed };
}

export type ClearResult = { kind: 'erase'; id: string } | { kind: 'update'; pin: Pin };

/**
 * Clearing a pin by hand. Within 10 minutes of making it, it's erased as a
 * mistake. After that a live pin becomes a ghost, and a ghost is cleared for good.
 */
export function clearPin(pin: Pin, now: number): ClearResult {
  if (pin.state === 'live' && now - pin.createdAt <= CLEAR_ERASE_WINDOW_MS) {
    return { kind: 'erase', id: pin.id };
  }
  if (pin.state === 'live') {
    return { kind: 'update', pin: toGhost(pin, now) };
  }
  return { kind: 'update', pin: { ...pin, state: 'cleared', updatedAt: now } };
}

export function toGhost(pin: Pin, now: number): Pin {
  return { ...pin, state: 'ghost', ghostStrength: GHOST_START_STRENGTH, updatedAt: now };
}
