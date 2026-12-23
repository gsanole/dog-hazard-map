import * as Location from 'expo-location';
import type { Coordinates, LocationPermission, LocationService } from '@dog-hazard-map/core';

/** The real LocationService, backed by expo-location. */
export const expoLocationService: LocationService = {
  async requestPermission(): Promise<LocationPermission> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === Location.PermissionStatus.GRANTED ? 'granted' : 'denied';
  },

  async getCurrentPosition(): Promise<Coordinates | null> {
    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      return {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracy ?? null,
      };
    } catch {
      // No fix right now (indoors, GPS off). The map still works without it.
      return null;
    }
  },
};
