import { clampCenter, wedgeIndexAt, RING_OUTER_RADIUS } from './geometry';

describe('wedgeIndexAt', () => {
  it('numbers four wedges clockwise from the top', () => {
    expect(wedgeIndexAt(0, -100, 4)).toBe(0); // up
    expect(wedgeIndexAt(100, 0, 4)).toBe(1); // right
    expect(wedgeIndexAt(0, 100, 4)).toBe(2); // down
    expect(wedgeIndexAt(-100, 0, 4)).toBe(3); // left
  });

  it('gives each of four wedges a 90 degree slice centred on its direction', () => {
    // 44 degrees right of straight up is still the top wedge; 46 is the right one.
    const at = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return wedgeIndexAt(Math.sin(r) * 100, -Math.cos(r) * 100, 4);
    };
    expect(at(44)).toBe(0);
    expect(at(46)).toBe(1);
    expect(at(-44)).toBe(0);
    expect(at(-46)).toBe(3);
  });

  it('splits six wedges into 60 degree slices', () => {
    const at = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return wedgeIndexAt(Math.sin(r) * 100, -Math.cos(r) * 100, 6);
    };
    expect(at(0)).toBe(0);
    expect(at(29)).toBe(0);
    expect(at(31)).toBe(1);
    expect(at(180)).toBe(3);
    expect(at(300)).toBe(5);
    expect(at(329)).toBe(5);
    expect(at(331)).toBe(0);
  });
});

describe('clampCenter', () => {
  const phone = { width: 390, height: 844 };

  it('leaves a press in the middle of the screen where it is', () => {
    expect(clampCenter({ x: 195, y: 420 }, phone)).toEqual({ x: 195, y: 420 });
  });

  it('pulls a press at the left edge in far enough for the whole ring to fit', () => {
    const c = clampCenter({ x: 5, y: 420 }, phone);
    expect(c.x - RING_OUTER_RADIUS).toBeGreaterThanOrEqual(0);
    expect(c.y).toBe(420);
  });

  it('pulls a press at the right edge in the same way', () => {
    const c = clampCenter({ x: 385, y: 420 }, phone);
    expect(c.x + RING_OUTER_RADIUS).toBeLessThanOrEqual(phone.width);
  });

  it('keeps the ring clear of the top and bottom of the screen', () => {
    const top = clampCenter({ x: 195, y: 0 }, phone);
    const bottom = clampCenter({ x: 195, y: 844 }, phone);
    expect(top.y - RING_OUTER_RADIUS).toBeGreaterThan(0);
    expect(bottom.y + RING_OUTER_RADIUS).toBeLessThan(phone.height);
  });

  it('centres the ring on a screen too narrow to fit it', () => {
    expect(clampCenter({ x: 10, y: 400 }, { width: 300, height: 800 }).x).toBe(150);
  });
});
