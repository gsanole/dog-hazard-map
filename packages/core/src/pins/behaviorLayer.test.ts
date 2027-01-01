import type { BehaviorLog } from './types';
import { BEHAVIOR_TYPES, behaviorLabel, filterLogs, logForRepeatReport } from './behaviorLayer';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 5, 15, 18, 0, 0).getTime();

const log = (id: string, optionId: string, at: number, over: Partial<BehaviorLog> = {}): BehaviorLog => ({
  id,
  optionId,
  latitude: 43,
  longitude: -88,
  accuracyMeters: 5,
  approximate: false,
  createdAt: at,
  updatedAt: at,
  deleted: false,
  ...over,
});

const logs = [
  log('today', 'sniffed-hard', NOW - 2 * 60 * 60 * 1000),
  log('yesterday', 'rolled', NOW - DAY),
  log('last-week', 'business', NOW - 6 * DAY),
  log('last-month', 'pulled', NOW - 20 * DAY),
  log('old', 'reacted', NOW - 90 * DAY),
  log('gone', 'rolled', NOW - DAY, { deleted: true }),
];
const ids = (list: BehaviorLog[]) => list.map((l) => l.id);

describe('filterLogs (AC-B2)', () => {
  it('shows everything not deleted by default, newest first', () => {
    expect(ids(filterLogs(logs, { range: 'all', types: null }, NOW))).toEqual(['today', 'yesterday', 'last-week', 'last-month', 'old']);
  });

  it('filters by date range', () => {
    expect(ids(filterLogs(logs, { range: 'today', types: null }, NOW))).toEqual(['today']);
    expect(ids(filterLogs(logs, { range: '7d', types: null }, NOW))).toEqual(['today', 'yesterday', 'last-week']);
    expect(ids(filterLogs(logs, { range: '30d', types: null }, NOW))).toEqual(['today', 'yesterday', 'last-week', 'last-month']);
  });

  it('filters by behavior type', () => {
    expect(ids(filterLogs(logs, { range: 'all', types: ['rolled', 'reacted'] }, NOW))).toEqual(['yesterday', 'old']);
  });

  it('an empty type list shows nothing', () => {
    expect(filterLogs(logs, { range: 'all', types: [] }, NOW)).toEqual([]);
  });

  it('never drops logs for being old: they never expire (AC-B1)', () => {
    expect(ids(filterLogs([log('ancient', 'rolled', NOW - 3650 * DAY)], { range: 'all', types: null }, NOW))).toEqual(['ancient']);
  });
});

describe('labels and types', () => {
  it('names every behavior, plus repeat aggression reports', () => {
    expect(behaviorLabel('sniffed-hard')).toBe('Sniffed hard');
    expect(behaviorLabel('aggressive-animal')).toBe('Aggressive animal report');
    expect(BEHAVIOR_TYPES.map((t) => t.id)).toContain('aggressive-animal');
    expect(BEHAVIOR_TYPES).toHaveLength(7);
  });

  it('gives every type a short chip name, so all seven fit on the map', () => {
    expect(BEHAVIOR_TYPES.map((t) => t.short)).toEqual(['Ate/chewed', 'Sniffed', 'Rolled', 'Pulled', 'Reacted', 'Business', 'Aggressive']);
    for (const t of BEHAVIOR_TYPES) expect(t.short.length).toBeLessThanOrEqual(10);
  });
});

describe('logForRepeatReport', () => {
  it('keeps an extra same-day aggression report as a private log (FR-18)', () => {
    const location = { latitude: 43.1, longitude: -88.1, accuracyMeters: 7, approximate: false };
    expect(logForRepeatReport({ location, id: 'x', now: NOW })).toEqual(
      log('x', 'aggressive-animal', NOW, { latitude: 43.1, longitude: -88.1, accuracyMeters: 7 }),
    );
  });
});
