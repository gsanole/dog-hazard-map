import { DARK, LIGHT, contrastRatio, type Palette } from './palette';

/** WCAG AA: normal text needs 4.5:1 against what it sits on. */
const AA = 4.5;

describe.each([
  ['light', LIGHT],
  ['dark', DARK],
] as [string, Palette][])('%s palette', (_name, t) => {
  it('main and secondary text are readable on sheets and raised panels', () => {
    for (const text of [t.ink, t.body, t.muted]) {
      expect(contrastRatio(text, t.surface)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(text, t.raised)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('text on the main button is readable', () => {
    expect(contrastRatio(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(AA);
  });

  it('danger, success, warning and link text are readable on sheets', () => {
    for (const text of [t.danger, t.success, t.warningText, t.link]) {
      expect(contrastRatio(text, t.surface)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('the yellow chip is readable', () => {
    expect(contrastRatio(t.chipText, t.chipBg)).toBeGreaterThanOrEqual(AA);
  });
});

describe('contrastRatio', () => {
  it('matches the WCAG formula at the extremes', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });
});
