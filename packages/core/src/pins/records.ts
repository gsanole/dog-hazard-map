import type { RadialPick } from '../radial/menu';
import { expiryFor } from './lifecycle';
import type { BehaviorLog, Pin, PinLocation } from './types';

export type SavedRecord = { kind: 'pin'; pin: Pin } | { kind: 'behavior'; log: BehaviorLog };

/** The first aggression level a new aggressive animal pin gets. */
const FIRST_AGGRESSION_LEVEL = 1;

/** Turns a radial menu pick into what gets saved: a pin, or a private behavior log. */
export function recordFromPick({
  pick,
  location,
  id,
  now,
}: {
  pick: RadialPick;
  location: PinLocation;
  id: string;
  now: number;
}): SavedRecord {
  const where = {
    latitude: location.latitude,
    longitude: location.longitude,
    accuracyMeters: location.accuracyMeters,
    approximate: location.approximate,
  };

  switch (pick.categoryId) {
    case 'behavior':
      return {
        kind: 'behavior',
        log: { id, optionId: pick.optionId, ...where, createdAt: now, updatedAt: now, deleted: false },
      };
    case 'found':
    case 'hazard':
      return {
        kind: 'pin',
        pin: {
          id,
          categoryId: pick.categoryId,
          optionId: pick.optionId,
          ...where,
          createdAt: now,
          updatedAt: now,
          expiresAt: expiryFor(pick.categoryId, pick.optionId, now),
          state: 'live',
          ghostStrength: null,
          lastGhostPassAt: null,
          aggressionLevel: pick.optionId === 'aggressive-animal' ? FIRST_AGGRESSION_LEVEL : null,
          lastReportAt: pick.optionId === 'aggressive-animal' ? now : null,
          aggressionDecayFrom: pick.optionId === 'aggressive-animal' ? now : null,
          photoPath: null,
          deleted: false,
        },
      };
    default:
      throw new Error(`Nothing can be saved for the ${pick.categoryId} category yet`);
  }
}
