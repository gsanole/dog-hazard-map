import type { CategoryId } from '@dog-hazard-map/core';

/** Category colours, matching the pin colours in the requirements. */
export const CATEGORY_COLORS: Record<CategoryId, string> = {
  found: '#1D4ED8',
  hazard: '#7C3AED',
  behavior: '#16A34A',
  social: '#64748B',
};

export const INK = '#0F172A';
export const MUTED_INK = '#475569';

/** Aggressive animals start orange; red and purple come with the level rules. */
export const AGGRESSIVE_ORANGE = '#EA580C';

/** The colour a pin is drawn in on the map. */
export function pinColor(pin: { categoryId: CategoryId; aggressionLevel: number | null }): string {
  if (pin.aggressionLevel !== null) return AGGRESSIVE_ORANGE;
  return CATEGORY_COLORS[pin.categoryId];
}
