/** A point on screen, in layout points (what React Native calls dp). */
export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The ring's hole in the middle, where the thumb rests. */
export const RING_INNER_RADIUS = 50;
/** The ring's outer edge. */
export const RING_OUTER_RADIUS = 168;
/** Space kept between the ring and the screen's sides. */
export const SIDE_MARGIN = 12;
/** Space kept above the ring for the menu's title. */
export const TOP_MARGIN = 62;
/** Space kept below the ring. */
export const BOTTOM_MARGIN = 36;

/**
 * Which wedge a drag points into, counting clockwise from straight up.
 * `dx` and `dy` are the thumb's offset from the ring's centre (screen y grows downward).
 * Each wedge is centred on its direction: with 4 wedges, 0 is up, 1 right, 2 down, 3 left.
 */
export function wedgeIndexAt(dx: number, dy: number, count: number): number {
  let degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (degrees < 0) degrees += 360;
  return Math.round(degrees / (360 / count)) % count;
}

/**
 * Where the ring opens for a press at `at`: the press point, pulled inward
 * just enough for the whole ring to fit on screen.
 */
export function clampCenter(at: Point, screen: Size): Point {
  return {
    x: clampAxis(at.x, RING_OUTER_RADIUS + SIDE_MARGIN, screen.width - RING_OUTER_RADIUS - SIDE_MARGIN, screen.width / 2),
    y: clampAxis(at.y, RING_OUTER_RADIUS + TOP_MARGIN, screen.height - RING_OUTER_RADIUS - BOTTOM_MARGIN, screen.height / 2),
  };
}

function clampAxis(value: number, min: number, max: number, middle: number): number {
  if (min > max) return middle;
  return Math.min(max, Math.max(min, value));
}
