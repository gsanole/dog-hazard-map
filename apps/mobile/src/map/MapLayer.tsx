import MapView from 'react-native-maps';
import { StyleSheet } from 'react-native';
import type { Region } from '@dog-hazard-map/core';

export interface MapLayerProps {
  /** Where the map looks. Leave out to use the provider's default view. */
  region?: Region;
  showsUserLocation: boolean;
}

/**
 * The one place the app touches the map library.
 * Today it's react-native-maps with the platform default (Apple Maps on iPhone).
 * Switching to Google later means changing this file, not the screens.
 */
export function MapLayer({ region, showsUserLocation }: MapLayerProps) {
  return (
    <MapView
      testID="map"
      style={StyleSheet.absoluteFill}
      region={region}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      toolbarEnabled={false}
    />
  );
}
