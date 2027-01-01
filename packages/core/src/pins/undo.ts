/** How long the Undo button stays after saving. */
export const QUICK_UNDO_MS = 5_000;

/** Milliseconds of quick undo left for something saved at `savedAt`. */
export function quickUndoRemaining(savedAt: number, now: number): number {
  return Math.max(0, QUICK_UNDO_MS - (now - savedAt));
}
