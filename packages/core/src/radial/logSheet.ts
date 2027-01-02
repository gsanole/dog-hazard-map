import { RADIAL_CATEGORIES, type RadialCategory } from './catalog';

/**
 * The categories as the Log here list shows them (the no-gesture way to log).
 * Same options as the hold-and-drag menu; Hazard first, since hazards are
 * what the app is mostly for.
 */
const ORDER = ['hazard', 'found', 'behavior', 'social'] as const;
const HINTS: Record<string, string> = {
  hazard: 'Glass, aggressive animal, chemicals…',
  found: 'Poop, dead animal, wildlife, food scraps',
  behavior: 'What your dog did · private to you',
  social: 'Coming later',
};

export const LOG_SHEET_CATEGORIES: (RadialCategory & { hint: string })[] = ORDER.map((id) => {
  const category = RADIAL_CATEGORIES.find((c) => c.id === id) as RadialCategory;
  return { ...category, hint: HINTS[id] };
});
