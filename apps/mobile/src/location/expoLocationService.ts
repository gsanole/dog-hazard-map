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
      return last ? toCoordinates(last.coords) : null;
    } catch {
      return null;
    }
  },

  async getCurrentPosition(): Promise<Coordinates | null> {
    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      return toCoordinates(coords);
    } catch {
      // No fix right now (indoors, GPS off). The map still works without it.
      return null;
    }
  },
};

function toCoordinates(coords: Location.LocationObjectCoords): Coordinates {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracyMeters: coords.accuracy ?? null,
  };
}
