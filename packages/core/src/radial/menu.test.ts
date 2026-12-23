import { RADIAL_CATEGORIES } from './catalog';
import {
  ARM_RADIUS,
  COMMIT_DISTANCE,
  DEAD_ZONE,
  closedMenu,
  pickOnRelease,
  radialReducer,
  type RadialState,
} from './menu';

const phone = { width: 390, height: 844 };
const centre = { x: 195, y: 420 };
const up = (d: number) => ({ x: centre.x, y: centre.y - d });
const down = (d: number) => ({ x: centre.x, y: centre.y + d });
const left = (d: number) => ({ x: centre.x - d, y: centre.y });
const right = (d: number) => ({ x: centre.x + d, y: centre.y });

function run(...events: Parameters<typeof radialReducer>[1][]): RadialState {
  return events.reduce(radialReducer, closedMenu);
}
const open = (at = centre) => ({ type: 'open' as const, at, screen: phone });
const move = (to: { x: number; y: number }) => ({ type: 'move' as const, to });

/** The open menu, or a test failure if it closed. */
function opened(state: RadialState) {
  if (state.phase === 'closed') throw new Error('expected the menu to be open');
  return state;
}

/** Opens at the centre and drags into a category far enough to open it. */
function openCategory(direction: (d: number) => { x: number; y: number }) {
  return [open(), move(direction(COMMIT_DISTANCE + 1)), move(centre)];
}

describe('the category catalog', () => {
  it('has Found up, Social right, Dog behavior down and Hazard left', () => {
    expect(RADIAL_CATEGORIES.map((c) => c.id)).toEqual(['found', 'social', 'behavior', 'hazard']);
  });

  it('offers Social as coming soon, with nothing to pick', () => {
    const social = RADIAL_CATEGORIES[1];
    expect(social.enabled).toBe(false);
    expect(social.options).toHaveLength(0);
  });

  it('has the agreed options for each category, in clockwise order from the top', () => {
    const labels = (id: string) => RADIAL_CATEGORIES.find((c) => c.id === id)!.options.map((o) => o.label);
    expect(labels('found')).toEqual(['Poop', 'Dead animal or bones', 'Wildlife spot', 'Food scraps']);
    expect(labels('hazard')).toEqual(['Glass', 'Aggressive or dangerous animal', 'Unknown substance', 'Chemicals or road salt']);
    expect(labels('behavior')).toEqual([
      'Tried to eat or chew',
      'Sniffed hard',
      'Rolled in something',
      'Pulled or lunged',
      'Reacted',
      'Did his business',
    ]);
  });
});

describe('opening the menu', () => {
  it('opens on the category ring', () => {
    expect(run(open()).phase).toBe('category');
  });

  it('is ready at once when the press is already in the middle', () => {
    const state = run(open());
    expect(state.phase !== 'closed' && state.armed).toBe(true);
  });

  it('opens near the middle, not at the edge, when pressed at the edge', () => {
    const state = run(open({ x: 2, y: 420 }));
    if (state.phase === 'closed') throw new Error('menu should be open');
    expect(state.center.x).toBeGreaterThan(150);
  });

  it('waits for the thumb to reach the centre when pressed at the edge', () => {
    const state = run(open({ x: 2, y: 420 }));
    expect(state.phase !== 'closed' && state.armed).toBe(false);
  });
});

describe('before the thumb reaches the centre', () => {
  it('ignores drags into wedges', () => {
    const state = opened(run(open({ x: 2, y: 420 }), move({ x: 2, y: 200 })));
    expect(state.highlighted).toBeNull();
    expect(state.fill).toBe(0);
  });

  it('becomes ready once the thumb comes within reach of the centre', () => {
    const opened = run(open({ x: 2, y: 420 }));
    if (opened.phase === 'closed') throw new Error('menu should be open');
    const c = opened.center;
    const state = radialReducer(opened, move({ x: c.x + ARM_RADIUS - 1, y: c.y }));
    expect(state.phase !== 'closed' && state.armed).toBe(true);
  });
});

describe('choosing a category', () => {
  it('highlights nothing while the thumb stays near the centre', () => {
    const state = run(open(), move(up(DEAD_ZONE - 1)));
    expect(state.phase !== 'closed' && state.highlighted).toBeNull();
  });

  it('highlights the wedge the thumb drags toward', () => {
    expect(opened(run(open(), move(left(80)))).highlighted).toBe(3);
    expect(opened(run(open(), move(down(80)))).highlighted).toBe(2);
  });

  it('fills the wedge as the thumb moves toward the outer edge', () => {
    const halfway = (DEAD_ZONE + COMMIT_DISTANCE) / 2;
    const state = run(open(), move(up(halfway)));
    expect(opened(state).fill).toBeCloseTo(0.5, 5);
  });

  it('empties the fill again when the thumb pulls back', () => {
    const state = run(open(), move(up(120)), move(up(DEAD_ZONE - 5)));
    expect(opened(state).fill).toBe(0);
  });

  it('opens the category once the fill reaches the outer edge', () => {
    const state = run(open(), move(left(COMMIT_DISTANCE)));
    expect(state.phase).toBe('option');
    expect(state.phase === 'option' && RADIAL_CATEGORIES[state.categoryIndex].id).toBe('hazard');
  });

  it('opens the options in the same place, so nothing jumps', () => {
    const { center } = opened(run(open({ x: 5, y: 420 })));
    const after = run(open({ x: 5, y: 420 }), move(center), move({ x: center.x - COMMIT_DISTANCE, y: center.y }));
    expect(opened(after).center).toEqual(center);
  });

  it('requires a trip back to the centre before an option can be picked', () => {
    const state = run(open(), move(left(COMMIT_DISTANCE)));
    expect(state.phase === 'option' && state.armed).toBe(false);
  });

  it('never opens Social, which is coming soon', () => {
    const state = run(open(), move(right(COMMIT_DISTANCE + 50)));
    expect(state.phase).toBe('category');
    expect(opened(state).highlighted).toBe(1);
    expect(opened(state).fill).toBe(0);
  });
});

describe('choosing an option', () => {
  it('ignores drags until the thumb has been back to the centre', () => {
    const state = run(open(), move(left(COMMIT_DISTANCE)), move(up(100)));
    expect(opened(state).highlighted).toBeNull();
  });

  it('highlights the option the thumb drags toward after visiting the centre', () => {
    const state = run(...openCategory(left), move(up(100)));
    expect(opened(state).highlighted).toBe(0);
  });

  it('uses six slices for Dog behavior', () => {
    const r = (60 * Math.PI) / 180;
    const state = run(...openCategory(down), move({ x: centre.x + Math.sin(r) * 100, y: centre.y - Math.cos(r) * 100 }));
    expect(opened(state).highlighted).toBe(1);
  });
});

describe('letting go', () => {
  it('picks the highlighted option', () => {
    const state = run(...openCategory(left), move(up(100)));
    expect(pickOnRelease(state)).toEqual({ categoryId: 'hazard', optionId: 'glass' });
  });

  it('picks nothing when let go near the centre', () => {
    const state = run(...openCategory(left), move(up(DEAD_ZONE - 5)));
    expect(pickOnRelease(state)).toBeNull();
  });

  it('picks nothing when let go before a category opened', () => {
    expect(pickOnRelease(run(open(), move(up(100))))).toBeNull();
  });

  it('picks nothing when the menu was never open', () => {
    expect(pickOnRelease(closedMenu)).toBeNull();
  });

  it('closes the menu', () => {
    const state = radialReducer(run(...openCategory(left), move(up(100))), { type: 'release' });
    expect(state.phase).toBe('closed');
  });
});
