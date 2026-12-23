import type { Coordinates } from './types';

/** Average length of one degree of latitude, in meters. */
export const METERS_PER_DEGREE_LATITUDE = 111_320;

/** A map region: a centre point plus how many degrees it spans each way. */
export interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

/**
 * A square region centred on `center` that spans `spanMeters`
 * north to south and east to west.
 */
export function regionAround(
  center: Pick<Coordinates, 'latitude' | 'longitude'>,
  spanMeters: number,
): Region {
  if (!(spanMeters > 0)) {
    throw new RangeError(`spanMeters must be a positive number, got ${spanMeters}`);
  }

  const latitudeDelta = spanMeters / METERS_PER_DEGREE_LATITUDE;
  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.cos((center.latitude * Math.PI) / 180);

  return {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta,
    longitudeDelta: spanMeters / metersPerDegreeLongitude,
  };
}
