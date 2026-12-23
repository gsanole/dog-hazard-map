import MapView from 'react-native-maps';
import { StyleSheet } from 'react-native';
import type { Region } from '@dog-hazard-map/core';

export interface MapLayerProps {
  /** Where the map looks. Leave out to use the provider's default view. */
  region?: Region;
  showsUserLocation: boolean;
  /** false freezes panning and zooming, e.g. while the radial menu is open. */
  interactive?: boolean;
}

/**
 * The one place the app touches the map library.
 * Today it's react-native-maps with the platform default (Apple Maps on iPhone).
 * Switching to Google later means changing this file, not the screens.
 */
export function MapLayer({ region, showsUserLocation, interactive = true }: MapLayerProps) {
  return (
    <MapView
      testID="map"
      style={StyleSheet.absoluteFill}
      region={region}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      rotateEnabled={interactive}
      pitchEnabled={interactive}
    />
  );
}
