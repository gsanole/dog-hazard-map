import * as Location from 'expo-location';
import type { Coordinates, LocationPermission, LocationService } from '@dog-hazard-map/core';

/** The real LocationService, backed by expo-location. */
export const expoLocationService: LocationService = {
  async requestPermission(): Promise<LocationPermission> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === Location.PermissionStatus.GRANTED ? 'granted' : 'denied';
  },

  async getLastKnownPosition(): Promise<Coordinates | null> {
    try {
      const last = await Location.getLastKnownPositionAsync();
      return last ? toCoordinates(last) : null;
    } catch {
      return null;
    }
  },

  async watchPosition(onUpdate) {
    const subscription = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 3 },
      (fix) => onUpdate(toCoordinates(fix)),
    );
    return () => subscription.remove();
  },

  async getCurrentPosition(): Promise<Coordinates | null> {
    try {
      const fix = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      return toCoordinates(fix);
    } catch {
      // No fix right now (indoors, GPS off). The map still works without it.
      return null;
    }
  },
};

function toCoordinates({ coords, timestamp }: Location.LocationObject): Coordinates {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: coords.accuracy ?? null,
    timestamp,
  };
}
