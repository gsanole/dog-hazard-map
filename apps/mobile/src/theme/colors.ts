import { aggressionBand, type CategoryId } from '@dog-hazard-map/core';

/** Category colours, matching the pin colours in the requirements. */
export const CATEGORY_COLORS: Record<CategoryId, string> = {
  found: '#1D4ED8',
  hazard: '#7C3AED',
  behavior: '#16A34A',
  social: '#64748B',
};

export const INK = '#0F172A';
export const MUTED_INK = '#475569';

/** Aggressive animals: orange 0–3, red 4–6, purple 7–9. */
export const AGGRESSIVE_ORANGE = '#EA580C';
export const AGGRESSIVE_RED = '#DC2626';
export const AGGRESSIVE_PURPLE = '#6B21A8';
const BAND_COLORS = { orange: AGGRESSIVE_ORANGE, red: AGGRESSIVE_RED, purple: AGGRESSIVE_PURPLE };

/** The colour a pin is drawn in on the map. */
export function pinColor(pin: { categoryId: CategoryId; aggressionLevel: number | null }): string {
  if (pin.aggressionLevel !== null) return BAND_COLORS[aggressionBand(pin.aggressionLevel)];
  return CATEGORY_COLORS[pin.categoryId];
}
