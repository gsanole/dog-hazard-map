import { act } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { COMMIT_DISTANCE } from '@dog-hazard-map/core';

export type Step = { x: number; y: number };

/** Jest's default window is 750 x 1334, so its middle is a safe place to open the ring. */
export const mid: Step = { x: 375, y: 667 };
export const leftBy = (d: number): Step => ({ x: mid.x - d, y: mid.y });
export const rightBy = (d: number): Step => ({ x: mid.x + d, y: mid.y });
export const upBy = (d: number): Step => ({ x: mid.x, y: mid.y - d });
export const downBy = (d: number): Step => ({ x: mid.x, y: mid.y + d });

/** Far enough into a wedge to open its category. */
export const OPEN = COMMIT_DISTANCE + 5;
/** Far enough into a wedge to highlight an option. */
export const PICK = 110;

/**
 * Holds at `start` until the menu opens, moves through `path`,
 * then lets go unless `finish` is false (to look at the menu mid-gesture).
 */
export async function holdAndDrag(start: Step, path: Step[], finish = true) {
  const gesture = createGestureController('radial-menu-gesture');
  await act(async () => {
    gesture.begin(start);
    gesture.activate(start);
    for (const p of path) gesture.update(p);
    if (finish) gesture.end(path.at(-1) ?? start);
  });
}

/** Hazard › Glass: out to Hazard (left), back to the centre, up to Glass. */
export const pickGlass = () => holdAndDrag(mid, [leftBy(OPEN), mid, upBy(PICK)]);
/** Dog behavior › Sniffed hard: out to Dog behavior (down), back, then 60 degrees clockwise. */
export const pickSniffedHard = () => {
  const r = (60 * Math.PI) / 180;
  return holdAndDrag(mid, [downBy(OPEN), mid, { x: mid.x + Math.sin(r) * PICK, y: mid.y - Math.cos(r) * PICK }]);
};
/** Hazard › Aggressive or dangerous animal: out to Hazard, back, then right (the second of four options). */
export const pickAggressive = () => holdAndDrag(mid, [leftBy(OPEN), mid, rightBy(PICK)]);
