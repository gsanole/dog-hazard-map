/** A position on Earth, plus how sure the phone is about it. */
export interface Coordinates {
  latitude: number;
  longitude: number;
  /** Radius of uncertainty in meters, or null if the phone didn't say. */
  accuracyMeters: number | null;
}

/**
 * Where location permission stands.
 * - `granted`: the app may read location while it's open.
 * - `denied`: the user said no, or it's turned off.
 */
export type LocationPermission = 'granted' | 'denied';

/**
 * What core needs from the phone's location hardware.
 * The app plugs in a real version (expo-location); tests plug in fakes.
 */
export interface LocationService {
  requestPermission(): Promise<LocationPermission>;
  getCurrentPosition(): Promise<Coordinates | null>;
}
