import { QUICK_UNDO_MS, quickUndoRemaining } from './undo';

describe('quick undo', () => {
  it('lasts 5 seconds', () => {
    expect(QUICK_UNDO_MS).toBe(5_000);
  });

  it('counts down from the moment of saving', () => {
    expect(quickUndoRemaining(10_000, 10_000)).toBe(5_000);
    expect(quickUndoRemaining(10_000, 12_000)).toBe(3_000);
  });

  it('is over after 5 seconds and never goes negative', () => {
    expect(quickUndoRemaining(10_000, 15_000)).toBe(0);
    expect(quickUndoRemaining(10_000, 60_000)).toBe(0);
  });
});
