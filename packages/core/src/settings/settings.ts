/** How an alert gets your attention (FR-26, AC-A10). */
export type AlertType = 'vibration' | 'sound' | 'both';
export const ALERT_TYPES: { id: AlertType; label: string }[] = [
  { id: 'vibration', label: 'Vibration' },
  { id: 'sound', label: 'Sound' },
  { id: 'both', label: 'Both' },
];

/** The alert distance dial: 50 to 300 ft in 25 ft steps (FR-26). */
export const ALERT_DISTANCE_MIN_FT = 50;
export const ALERT_DISTANCE_MAX_FT = 300;
export const ALERT_DISTANCE_STEP_FT = 25;

export interface Settings {
  alertDistanceFt: number;
  alertType: AlertType;
}

export const DEFAULT_SETTINGS: Settings = { alertDistanceFt: 100, alertType: 'vibration' };

/** A distance snapped onto the dial: within 50–300 ft and on a 25 ft step. */
function onDial(ft: number): number {
  const clamped = Math.min(ALERT_DISTANCE_MAX_FT, Math.max(ALERT_DISTANCE_MIN_FT, ft));
  const steps = Math.round((clamped - ALERT_DISTANCE_MIN_FT) / ALERT_DISTANCE_STEP_FT);
  return ALERT_DISTANCE_MIN_FT + steps * ALERT_DISTANCE_STEP_FT;
}

/** One step up (+1) or down (-1) the dial, stopping at the ends. */
export function stepAlertDistance(current: number, direction: 1 | -1): number {
  return onDial(current + direction * ALERT_DISTANCE_STEP_FT);
}

/** Saved settings, made safe: anything missing, unreadable or out of range falls back sensibly. */
export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    saved = raw ? (JSON.parse(raw) as typeof saved) : {};
  } catch {
    saved = {};
  }
  const distance = typeof saved.alertDistanceFt === 'number' ? onDial(saved.alertDistanceFt) : DEFAULT_SETTINGS.alertDistanceFt;
  const type = ALERT_TYPES.some((t) => t.id === saved.alertType) ? (saved.alertType as AlertType) : DEFAULT_SETTINGS.alertType;
  return { alertDistanceFt: distance, alertType: type };
}
