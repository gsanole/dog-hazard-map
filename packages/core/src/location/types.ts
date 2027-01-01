/** A position on Earth, plus how sure the phone is about it. */
export interface Coordinates {
  latitude: number;
  longitude: number;
  /** Radius of uncertainty in meters, or null if the phone didn't say. */
  accuracyMeters: number | null;
  /** When the phone took this fix, in ms since the epoch. */
  timestamp: number;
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
  /**
   * Where the phone last saw you, cached by the OS. Instant, but may be stale
   * or less accurate. null if the phone has nothing cached.
   */
  getLastKnownPosition(): Promise<Coordinates | null>;
  /** A fresh fix from GPS. Accurate, but can take a few seconds. null if none. */
  getCurrentPosition(): Promise<Coordinates | null>;
  /** Calls `onUpdate` with each new fix as you move. Returns a function that stops watching. */
  watchPosition(onUpdate: (position: Coordinates) => void): Promise<() => void>;
}
