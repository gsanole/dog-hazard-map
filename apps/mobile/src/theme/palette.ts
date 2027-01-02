import type { CategoryId } from '@dog-hazard-map/core';

/** Every colour the app draws with, in light and dark. The app follows the iPhone's setting. */
export interface Palette {
  scheme: 'light' | 'dark';
  /** Full-screen backgrounds (welcome screen). */
  background: string;
  /** Sheets, cards and round buttons. */
  surface: string;
  /** Panels and buttons sitting on a sheet. */
  raised: string;
  /** Borders and dividers. */
  line: string;
  /** Main text. */
  ink: string;
  /** Body text. */
  body: string;
  /** Secondary text. */
  muted: string;
  /** Placeholder-grey text and icons. */
  faint: string;
  /** The main button (Start walk, Undo, Done…) and its text. */
  primary: string;
  onPrimary: string;
  danger: string;
  dangerLine: string;
  dangerBg: string;
  success: string;
  warningText: string;
  link: string;
  /** The yellow "Not synced" / "photo didn't upload" chip. */
  chipBg: string;
  chipText: string;
  /** The ring around pins on the map. */
  pinOutline: string;
  category: Record<CategoryId, string>;
  aggressive: { orange: string; red: string; purple: string };
}

export const LIGHT: Palette = {
  scheme: 'light',
  background: '#F6F5F0',
  surface: '#FFFFFF',
  raised: '#F1F5F9',
  line: '#CBD5E1',
  ink: '#0F172A',
  body: '#334155',
  muted: '#475569',
  faint: '#94A3B8',
  primary: '#0F172A',
  onPrimary: '#FFFFFF',
  danger: '#B91C1C',
  dangerLine: '#FCA5A5',
  dangerBg: '#FEE2E2',
  success: '#15803D',
  warningText: '#B45309',
  link: '#1D4ED8',
  chipBg: '#FEF3C7',
  chipText: '#78350F',
  pinOutline: '#FFFFFF',
  category: { found: '#1D4ED8', hazard: '#7C3AED', behavior: '#16A34A', social: '#64748B' },
  aggressive: { orange: '#EA580C', red: '#DC2626', purple: '#6B21A8' },
};

export const DARK: Palette = {
  scheme: 'dark',
  background: '#15181D',
  surface: '#1E2228',
  raised: '#262B33',
  line: '#3A414C',
  ink: '#F1F5F9',
  body: '#CBD5E1',
  muted: '#A3ADBA',
  faint: '#7B8592',
  primary: '#F1F5F9',
  onPrimary: '#15181D',
  danger: '#FCA5A5',
  dangerLine: '#7F1D1D',
  dangerBg: '#450A0A',
  success: '#4ADE80',
  warningText: '#FBBF24',
  link: '#60A5FA',
  chipBg: '#422006',
  chipText: '#FDE68A',
  pinOutline: '#E2E8F0',
  // A shade brighter, so the categories stay easy to tell apart on dark.
  category: { found: '#3B82F6', hazard: '#8B5CF6', behavior: '#22C55E', social: '#64748B' },
  aggressive: { orange: '#F97316', red: '#EF4444', purple: '#A855F7' },
};

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** The WCAG contrast ratio between two colours, from 1 (same) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
