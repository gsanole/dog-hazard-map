export type CategoryId = 'found' | 'social' | 'behavior' | 'hazard';

export interface RadialOption {
  id: string;
  label: string;
}

export interface RadialCategory {
  id: CategoryId;
  label: string;
  /** false shows the wedge as "coming soon" and never opens it. */
  enabled: boolean;
  /** Options in clockwise order, starting at the top. */
  options: readonly RadialOption[];
}

/** The four categories, clockwise from the top: up, right, down, left. */
export const RADIAL_CATEGORIES: readonly RadialCategory[] = [
  {
    id: 'found',
    label: 'Found',
    enabled: true,
    options: [
      { id: 'poop', label: 'Poop' },
      { id: 'dead-animal', label: 'Dead animal or bones' },
      { id: 'wildlife', label: 'Wildlife spot' },
      { id: 'food-scraps', label: 'Food scraps' },
    ],
  },
  { id: 'social', label: 'Social', enabled: false, options: [] },
  {
    id: 'behavior',
    label: 'Dog behavior',
    enabled: true,
    options: [
      { id: 'ate-or-chewed', label: 'Tried to eat or chew' },
      { id: 'sniffed-hard', label: 'Sniffed hard' },
      { id: 'rolled', label: 'Rolled in something' },
      { id: 'pulled', label: 'Pulled or lunged' },
      { id: 'reacted', label: 'Reacted' },
      { id: 'business', label: 'Did his business' },
    ],
  },
  {
    id: 'hazard',
    label: 'Hazard',
    enabled: true,
    options: [
      { id: 'glass', label: 'Glass' },
      { id: 'aggressive-animal', label: 'Aggressive or dangerous animal' },
      { id: 'unknown-substance', label: 'Unknown substance' },
      { id: 'chemicals', label: 'Chemicals or road salt' },
    ],
  },
];
