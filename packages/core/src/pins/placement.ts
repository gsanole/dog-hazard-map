import type { Coordinates } from '../location/types';
import type { PinLocation } from './types';

/** 65 ft. A fix less accurate than this makes the pin approximate. */
export const APPROXIMATE_ACCURACY_METERS = 65 * 0.3048;
/** A fix older than this no longer counts as "where you are now". */
export const MAX_FIX_AGE_MS = 60_000;

export interface PlacementInput {
  /** The newest GPS fix, or null if there has been none. */
  latest: Coordinates | null;
  /** Where your thumb pressed on the map, as a map coordinate, if known. */
  press: { latitude: number; longitude: number } | null;
  /** A spot picked by hand (Log here › Change). It wins, and counts as exact. */
  chosen?: { latitude: number; longitude: number } | null;
  now: number;
}

/**
 * Where a new pin goes. Your current fix when it's fresh; otherwise the
 * press point; otherwise an old fix. Anything but a fresh, accurate fix is
 * marked approximate. Returns null only when there is nothing to go on.
 */
export function choosePinLocation({ latest, press, chosen = null, now }: PlacementInput): PinLocation | null {
  if (chosen) {
    return { latitude: chosen.latitude, longitude: chosen.longitude, accuracyMeters: null, approximate: false };
  }
  if (latest && now - latest.timestamp <= MAX_FIX_AGE_MS) {
    return {
      latitude: latest.latitude,
      longitude: latest.longitude,
      accuracyMeters: latest.accuracyMeters,
      approximate:
        latest.accuracyMeters === null || latest.accuracyMeters > APPROXIMATE_ACCURACY_METERS,
    };
  }
  if (press) {
    return { latitude: press.latitude, longitude: press.longitude, accuracyMeters: null, approximate: true };
  }
  if (latest) {
    return {
      latitude: latest.latitude,
      longitude: latest.longitude,
      accuracyMeters: latest.accuracyMeters,
      approximate: true,
    };
  }
  return null;
}
