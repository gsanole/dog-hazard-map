import type { Coordinates } from './types';

/** Readings less accurate than 65 ft are too rough to warn about pins (AC-A7). */
const USABLE_ACCURACY_METERS = 65 * 0.3048;
/** On a walk, alerts count as paused after this long without a usable reading. */
export const GPS_PAUSE_AFTER_MS = 30_000;
/** With location allowed, say we're still looking after this long without a live fix. */
export const FINDING_LOCATION_AFTER_MS = 15_000;

export function isUsableFix(fix: Coordinates): boolean {
  return fix.accuracyMeters !== null && fix.accuracyMeters <= USABLE_ACCURACY_METERS;
}

/**
 * Walk mode's "Waiting for GPS · alerts paused". The phone stops sending
 * readings when you stand still, so silence alone isn't lost signal: alerts
 * only count as paused when the latest reading is too rough and there's been
 * no usable one for 30 seconds. Lost signal makes iPhone fall back to rough
 * Wi-Fi and cell readings, which is what this catches.
 */
export function gpsPaused({
  latest,
  lastUsableAt,
  walkingSince,
  now,
}: {
  latest: Coordinates | null;
  lastUsableAt: number | null;
  walkingSince: number;
  now: number;
}): boolean {
  if (latest && isUsableFix(latest)) return false;
  return now - Math.max(lastUsableAt ?? walkingSince, walkingSince) >= GPS_PAUSE_AFTER_MS;
}

/** "Finding your location…": allowed, but no live fix after 15 seconds. */
export function showFindingLocation({
  allowedAt,
  hasLiveFix,
  now,
}: {
  allowedAt: number | null;
  hasLiveFix: boolean;
  now: number;
}): boolean {
  return allowedAt !== null && !hasLiveFix && now - allowedAt >= FINDING_LOCATION_AFTER_MS;
}
