import { alertRadiusMeters } from '../alerts/alerts';
import { RADIAL_CATEGORIES } from '../radial/catalog';
import { aggressionBand } from './aggression';
import { AGGRESSION_DECAY_EVERY_MS, AGGRESSION_DECAY_STEP, GHOST_START_STRENGTH } from './lifecycle';
import type { Pin } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 29" */
function day(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Dec 30, 4:12 pm" */
function dayAndTime(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${day(ms)}, ${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

function fromNow(ms: number, now: number): string {
  const days = Math.floor((ms - now) / DAY_MS);
  if (days < 1) return 'within a day';
  return days === 1 ? 'in 1 day' : `in ${days} days`;
}

export interface PinFacts {
  title: string;
  subtitle: string;
  /** Label / value pairs, in order. */
  rows: [string, string][];
  note: string | null;
}

/** What the pin sheet says about a pin, in plain words. */
export function pinFacts(pin: Pin, now: number, dialFt: number): PinFacts {
  const category = RADIAL_CATEGORIES.find((c) => c.id === pin.categoryId);
  const label = category?.options.find((o) => o.id === pin.optionId)?.label ?? pin.optionId;
  const isAggressive = pin.aggressionLevel !== null;

  if (pin.state === 'ghost') {
    const strength = pin.ghostStrength ?? GHOST_START_STRENGTH;
    const walks = strength === 1 ? '1 more walk' : `${strength} more walks`;
    return {
      title: `${isAggressive ? 'Aggressive animal' : label} (faded)`,
      subtitle: `${category?.label ?? ''} · something was here`,
      rows: [
        ['Logged', day(pin.createdAt)],
        ['Strength', `${strength} of ${GHOST_START_STRENGTH}`],
      ],
      note: `It disappears after ${walks} past it with nothing logged. Log a behavior near it to bring it back.`,
    };
  }

  if (isAggressive) {
    const level = pin.aggressionLevel as number;
    const reachFt = Math.round(alertRadiusMeters(pin, dialFt) / 0.3048);
    const multiple = Math.round(reachFt / dialFt);
    const rows: [string, string][] = [
      ['Last counted report', pin.lastReportAt !== null ? day(pin.lastReportAt) : '—'],
      ['Alerts from', `${reachFt} ft (${multiple === 1 ? 'your dial' : `${multiple}× your dial`})`],
    ];
    if (pin.aggressionDecayFrom !== null) {
      rows.push([`Next drop to ${Math.max(0, level - AGGRESSION_DECAY_STEP)}`, day(pin.aggressionDecayFrom + AGGRESSION_DECAY_EVERY_MS)]);
    }
    return {
      title: 'Aggressive animal',
      subtitle: `Level ${level} of 9 · ${aggressionBand(level)}`,
      rows,
      note: 'Drops 0.5 every 2 weeks with no reports. One report a day counts.',
    };
  }

  const rows: [string, string][] = [['Logged', dayAndTime(pin.createdAt)]];
  if (pin.expiresAt !== null) rows.push(['Turns into a ghost', fromNow(pin.expiresAt, now)]);
  rows.push(['Spot', pin.approximate ? 'approximate' : 'exact (GPS)']);
  return { title: label, subtitle: `${category?.label ?? ''} · logged by you`, rows, note: null };
}
