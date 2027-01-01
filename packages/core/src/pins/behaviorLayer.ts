import { RADIAL_CATEGORIES } from '../radial/catalog';
import { sameLocalDay } from './sameLocalDay';
import type { BehaviorLog, PinLocation } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The date ranges the layer can show. */
export type LogRange = 'today' | '7d' | '30d' | 'all';
export const LOG_RANGES: { id: LogRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'all', label: 'All' },
];

/** The option id an extra same-day aggression report is kept under. */
export const REPEAT_REPORT_OPTION = 'aggressive-animal';

/** Short names for the filter chips; the full label is still what screen readers hear. */
const SHORT_NAMES: Record<string, string> = {
  'ate-or-chewed': 'Ate/chewed',
  'sniffed-hard': 'Sniffed',
  rolled: 'Rolled',
  pulled: 'Pulled',
  reacted: 'Reacted',
  business: 'Business',
  [REPEAT_REPORT_OPTION]: 'Aggressive',
};

/** Every kind of entry in the layer: the Dog behavior options, plus repeat aggression reports. */
export const BEHAVIOR_TYPES: { id: string; label: string; short: string }[] = [
  ...(RADIAL_CATEGORIES.find((c) => c.id === 'behavior')?.options ?? []).map((o) => ({ id: o.id, label: o.label })),
  { id: REPEAT_REPORT_OPTION, label: 'Aggressive animal report' },
].map((t) => ({ ...t, short: SHORT_NAMES[t.id] ?? t.label }));

export function behaviorLabel(optionId: string): string {
  return BEHAVIOR_TYPES.find((t) => t.id === optionId)?.label ?? optionId;
}

export interface LogFilter {
  range: LogRange;
  /** Types to show, or null for all of them. */
  types: string[] | null;
}

/** The logs to draw, newest first. Logs never expire, so old ones stay under "All" (AC-B1). */
export function filterLogs(logs: BehaviorLog[], filter: LogFilter, now: number): BehaviorLog[] {
  const since = filter.range === '7d' ? now - 7 * DAY_MS : filter.range === '30d' ? now - 30 * DAY_MS : -Infinity;
  return logs
    .filter((l) => !l.deleted)
    .filter((l) => (filter.range === 'today' ? sameLocalDay(l.createdAt, now) : l.createdAt >= since))
    .filter((l) => filter.types === null || filter.types.includes(l.optionId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** An extra same-day aggression report doesn't raise the level, but it's still kept in the layer (FR-18). */
export function logForRepeatReport({ location, id, now }: { location: PinLocation; id: string; now: number }): BehaviorLog {
  return {
    id,
    optionId: REPEAT_REPORT_OPTION,
    latitude: location.latitude,
    longitude: location.longitude,
    accuracyMeters: location.accuracyMeters,
    approximate: location.approximate,
    createdAt: now,
    updatedAt: now,
    deleted: false,
  };
}
