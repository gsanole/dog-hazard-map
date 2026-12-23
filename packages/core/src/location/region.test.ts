import { regionAround, METERS_PER_DEGREE_LATITUDE } from './region';

describe('regionAround', () => {
  const milwaukee = { latitude: 43.0, longitude: -88.0 };

  it('centres the region on the given position', () => {
    const region = regionAround(milwaukee, 300);

    expect(region.latitude).toBe(43.0);
    expect(region.longitude).toBe(-88.0);
  });

  it('spans the requested distance north to south', () => {
    const region = regionAround(milwaukee, 300);

    expect(region.latitudeDelta * METERS_PER_DEGREE_LATITUDE).toBeCloseTo(300, 5);
  });

  it('widens the longitude span away from the equator so east to west covers the same distance', () => {
    const region = regionAround(milwaukee, 300);
    const metersPerDegreeLongitude = METERS_PER_DEGREE_LATITUDE * Math.cos((43.0 * Math.PI) / 180);

    expect(region.longitudeDelta * metersPerDegreeLongitude).toBeCloseTo(300, 5);
  });

  it('rejects a span that is not a positive number', () => {
    expect(() => regionAround(milwaukee, 0)).toThrow(RangeError);
    expect(() => regionAround(milwaukee, -5)).toThrow(RangeError);
  });
});
