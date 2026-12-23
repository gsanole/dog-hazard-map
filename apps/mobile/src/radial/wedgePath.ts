import type { Point } from '@dog-hazard-map/core';

/** Gap between neighbouring wedges, in degrees on each side. */
const GAP_DEGREES = 4;

/** A point `radius` away from `center`, `degrees` clockwise from straight up. */
export function polar(center: Point, radius: number, degrees: number): Point {
  const r = (degrees * Math.PI) / 180;
  return { x: center.x + radius * Math.sin(r), y: center.y - radius * Math.cos(r) };
}

/**
 * SVG path for wedge `index` of `count`, between `inner` and `outer` radius.
 * Wedges are centred on their direction, clockwise from the top.
 */
export function wedgePath(
  center: Point,
  index: number,
  count: number,
  inner: number,
  outer: number,
): string {
  const span = 360 / count;
  const mid = index * span;
  const start = mid - span / 2 + GAP_DEGREES;
  const end = mid + span / 2 - GAP_DEGREES;
  const fmt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const o0 = polar(center, outer, start);
  const o1 = polar(center, outer, end);
  const i1 = polar(center, inner, end);
  const i0 = polar(center, inner, start);
  return `M${fmt(o0)} A${outer} ${outer} 0 0 1 ${fmt(o1)} L${fmt(i1)} A${inner} ${inner} 0 0 0 ${fmt(i0)} Z`;
}
