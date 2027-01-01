import { RADIAL_CATEGORIES, type CategoryId } from './catalog';
import { clampCenter, wedgeIndexAt, type Point, type Size } from './geometry';

/**
 * How long the thumb must hold still before the menu opens, in ms.
 * Kept under 500: the map library's own long press fires at 500 ms on iPhone
 * and would take the touch away from the menu.
 */
export const HOLD_TO_OPEN_MS = 350;
/** The thumb counts as "at the centre" within this distance of it. */
export const ARM_RADIUS = 32;
/** Inside this distance nothing is highlighted, so small wobbles don't pick. */
export const DEAD_ZONE = 40;
/** Dragging this far into a category's wedge fills it and opens it. */
export const COMMIT_DISTANCE = 155;

interface OpenMenu {
  center: Point;
  /** false until the thumb has been to the centre in this phase. */
  armed: boolean;
  /** Index of the wedge the thumb points into, or null. */
  highlighted: number | null;
  /** How full the highlighted category wedge is, 0 to 1. Always 0 for options. */
  fill: number;
}

export type RadialState =
  | { phase: 'closed' }
  | ({ phase: 'category' } & OpenMenu)
  | ({ phase: 'option'; categoryIndex: number } & OpenMenu);

export type RadialEvent =
  | { type: 'open'; at: Point; screen: Size }
  | { type: 'move'; to: Point }
  | { type: 'release' };

export interface RadialPick {
  categoryId: CategoryId;
  optionId: string;
}

export const closedMenu: RadialState = { phase: 'closed' };

export function radialReducer(state: RadialState, event: RadialEvent): RadialState {
  switch (event.type) {
    case 'open': {
      const center = clampCenter(event.at, event.screen);
      return {
        phase: 'category',
        center,
        armed: distance(event.at, center) <= ARM_RADIUS,
        highlighted: null,
        fill: 0,
      };
    }
    case 'release':
      return closedMenu;
    case 'move':
      return state.phase === 'closed' ? state : onMove(state, event.to);
  }
}

/** What letting go right now would pick, if anything. */
export function pickOnRelease(state: RadialState): RadialPick | null {
  if (state.phase !== 'option' || !state.armed || state.highlighted === null) return null;
  const category = RADIAL_CATEGORIES[state.categoryIndex];
  const option = category.options[state.highlighted];
  return option ? { categoryId: category.id, optionId: option.id } : null;
}

/** The wedges currently on screen: categories, or the open category's options. */
export function wedgeCount(state: Exclude<RadialState, { phase: 'closed' }>): number {
  return state.phase === 'category'
    ? RADIAL_CATEGORIES.length
    : RADIAL_CATEGORIES[state.categoryIndex].options.length;
}

function onMove(
  state: Exclude<RadialState, { phase: 'closed' }>,
  to: Point,
): RadialState {
  const dx = to.x - state.center.x;
  const dy = to.y - state.center.y;
  const d = Math.hypot(dx, dy);

  if (!state.armed) {
    return d <= ARM_RADIUS ? { ...state, armed: true, highlighted: null, fill: 0 } : state;
  }

  if (d < DEAD_ZONE) {
    return { ...state, highlighted: null, fill: 0 };
  }

  const highlighted = wedgeIndexAt(dx, dy, wedgeCount(state));

  if (state.phase === 'option') {
    return { ...state, highlighted, fill: 0 };
  }

  if (!RADIAL_CATEGORIES[highlighted].enabled) {
    return { ...state, highlighted, fill: 0 };
  }

  if (d >= COMMIT_DISTANCE) {
    return {
      phase: 'option',
      categoryIndex: highlighted,
      center: state.center,
      armed: false,
      highlighted: null,
      fill: 0,
    };
  }

  return { ...state, highlighted, fill: (d - DEAD_ZONE) / (COMMIT_DISTANCE - DEAD_ZONE) };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
