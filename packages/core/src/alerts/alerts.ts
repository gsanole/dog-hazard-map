import type { Coordinates } from '../location/types';
import { RADIAL_CATEGORIES } from '../radial/catalog';
import type { Pin } from '../pins/types';
import { sameLocalDay } from '../pins/sameLocalDay';

/** The alert distance dial's default, in feet (FR-26). */
export const DEFAULT_ALERT_DISTANCE_FT = 100; // same as DEFAULT_SETTINGS.alertDistanceFt
/** After alerting, a pin re-arms only once you are this many times its radius away (AC-A5). */
export const REARM_FACTOR = 1.5;
/** Pins coming into range this close together share one buzz (AC-A6). */
export const ALERT_GROUP_MS = 5_000;
/** Readings less accurate than this are skipped (AC-A7). */
export const MAX_FIX_ACCURACY_FT = 65;
/** Only this many of the nearest pins are watched at once (FR-25, AC-A8). */
export const WATCHED_PIN_LIMIT = 20;

const METERS_PER_FOOT = 0.3048;
export const feetToMeters = (ft: number) => ft * METERS_PER_FOOT;

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Ground distance between two points in meters (haversine). */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/**
 * How close you get before a pin alerts. Aggressive animals reach further as
 * their level rises: orange (0–3) 1x the dial, red (4–6) 2x, purple (7–9) 3x.
 */
export function alertRadiusMeters(pin: Pin, dialFt: number): number {
  const level = pin.aggressionLevel;
  let multiple = 1;
  if (level !== null) multiple = level >= 7 ? 3 : level >= 4 ? 2 : 1;
  return feetToMeters(dialFt * multiple);
}

/** Only live pins alert. Ghosts, cleared and deleted pins never do (AC-A4). */
const canAlert = (pin: Pin) => pin.state === 'live' && !pin.deleted;

/** A ghost you're passing: entered its radius, not yet left beyond 1.5x. */
export interface GhostPass {
  pinId: string;
  latitude: number;
  longitude: number;
  /** Something was logged within 75 ft while passing, so it wasn't ignored. */
  loggedNear: boolean;
}

export interface WalkState {
  /** Pins that alerted and haven't re-armed yet. */
  alerted: string[];
  /** Ghosts being passed right now. */
  passing: GhostPass[];
  /** The current group of alerts sharing one buzz, if one is open. */
  group: { startedAt: number; pinIds: string[] } | null;
}

export const initialWalkState: WalkState = { alerted: [], passing: [], group: null };

export interface CheckResult {
  state: WalkState;
  /** Pins you just came into range of. */
  entered: Pin[];
  /** The nearest pins being watched. */
  watched: Pin[];
  /** The reading was too rough to use; nothing changed. */
  skipped: boolean;
  /** true when this check should vibrate or sound. */
  buzz: boolean;
  /** What the banner shows: every pin in the current group, or null if nothing new. */
  alert: { pinIds: string[] } | null;
  /** Ghosts weakened by an ignored pass, to save. */
  changedPins: Pin[];
}

/** Within this many feet, a log during a pass means the ghost wasn't ignored (FR-16). */
const PASS_LOG_FT = 75;

/** Tell walk mode something was logged here, so ghosts being passed nearby don't lose strength. */
export function noteLog(state: WalkState, where: { latitude: number; longitude: number }): WalkState {
  return {
    ...state,
    passing: state.passing.map((p) =>
      distanceMeters(p, where) <= feetToMeters(PASS_LOG_FT) ? { ...p, loggedNear: true } : p,
    ),
  };
}

/**
 * Ghost passes (FR-16): entering a ghost's radius starts a pass; leaving beyond
 * 1.5x ends it. An ignored pass takes 1 strength, at most once per ghost per
 * calendar day, and the ghost is cleared at 0.
 */
function trackGhosts(passing: GhostPass[], pins: Pin[], fix: Coordinates, dialFt: number, now: number) {
  const ghosts = new Map(pins.filter((p) => p.state === 'ghost' && !p.deleted).map((p) => [p.id, p]));
  const changedPins: Pin[] = [];
  const stillPassing: GhostPass[] = [];

  for (const pass of passing) {
    const ghost = ghosts.get(pass.pinId);
    if (!ghost) continue;
    if (distanceMeters(fix, ghost) <= alertRadiusMeters(ghost, dialFt) * REARM_FACTOR) {
      stillPassing.push(pass);
      continue;
    }
    if (pass.loggedNear || sameLocalDay(ghost.lastGhostPassAt, now)) continue;
    const strength = Math.max(0, (ghost.ghostStrength ?? 1) - 1);
    changedPins.push({
      ...ghost,
      ghostStrength: strength,
      lastGhostPassAt: now,
      state: strength === 0 ? 'cleared' : 'ghost',
      updatedAt: now,
    });
  }

  const tracked = new Set(stillPassing.map((p) => p.pinId));
  for (const ghost of ghosts.values()) {
    if (tracked.has(ghost.id)) continue;
    if (distanceMeters(fix, ghost) <= alertRadiusMeters(ghost, dialFt)) {
      stillPassing.push({ pinId: ghost.id, latitude: ghost.latitude, longitude: ghost.longitude, loggedNear: false });
    }
  }
  return { passing: stillPassing, changedPins };
}

/** Checks one location reading during walk mode. Pure: the caller keeps the state. */
export function checkPosition({
  state,
  pins,
  fix,
  dialFt,
  now,
}: {
  state: WalkState;
  pins: Pin[];
  fix: Coordinates;
  dialFt: number;
  now: number;
}): CheckResult {
  const none = { entered: [], watched: [], buzz: false, alert: null, changedPins: [] };
  if (fix.accuracyMeters === null || fix.accuracyMeters > feetToMeters(MAX_FIX_ACCURACY_FT)) {
    return { state, skipped: true, ...none };
  }

  const live = pins
    .filter(canAlert)
    .map((pin) => ({ pin, distance: distanceMeters(fix, pin) }))
    .sort((a, b) => a.distance - b.distance);
  const watched = live.slice(0, WATCHED_PIN_LIMIT);
  const byId = new Map(live.map((l) => [l.pin.id, l]));

  // Re-arm pins you've walked well away from, and forget ones that no longer alert.
  const alerted = state.alerted.filter((id) => {
    const found = byId.get(id);
    return found !== undefined && found.distance <= alertRadiusMeters(found.pin, dialFt) * REARM_FACTOR;
  });

  const held = new Set(alerted);
  const entered = watched
    .filter(({ pin, distance }) => !held.has(pin.id) && distance <= alertRadiusMeters(pin, dialFt))
    .map(({ pin }) => pin);

  let group = state.group && now - state.group.startedAt < ALERT_GROUP_MS ? state.group : null;
  let buzz = false;
  if (entered.length > 0) {
    const ids = entered.map((p) => p.id);
    if (group) {
      group = { ...group, pinIds: [...group.pinIds, ...ids] };
    } else {
      group = { startedAt: now, pinIds: ids };
      buzz = true;
    }
  }

  const ghostPasses = trackGhosts(state.passing, pins, fix, dialFt, now);

  return {
    state: { alerted: [...alerted, ...entered.map((p) => p.id)], passing: ghostPasses.passing, group },
    changedPins: ghostPasses.changedPins,
    entered,
    watched: watched.map((w) => w.pin),
    skipped: false,
    buzz,
    alert: entered.length > 0 && group ? { pinIds: group.pinIds } : null,
  };
}

/** The banner's words: the one thing ahead by name, or how many. */
export function alertMessage(pins: Pin[]): string {
  if (pins.length === 1) {
    const [pin] = pins;
    const option = RADIAL_CATEGORIES.find((c) => c.id === pin.categoryId)?.options.find((o) => o.id === pin.optionId);
    return `Heads up: ${option?.label ?? 'something'} ahead`;
  }
  return `Heads up: ${pins.length} spots ahead`;
}
