import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import type { Point, Region } from '@dog-hazard-map/core';

export interface MapPin {
  id: string;
  latitude: number;
  longitude: number;
  color: string;
  /** Drawn with a dashed outline when the spot may be off. */
  approximate: boolean;
  /** Drawn faded: something was here. */
  ghost: boolean;
}

export interface MapLayerProps {
  /** Where the map looks. Leave out to use the provider's default view. */
  region?: Region;
  showsUserLocation: boolean;
  /** false freezes panning and zooming, e.g. while the radial menu is open. */
  interactive?: boolean;
  pins?: MapPin[];
}

export interface MapLayerHandle {
  /** The map coordinate under a point on screen, or null if the map can't say. */
  coordinateAt(point: Point): Promise<{ latitude: number; longitude: number } | null>;
}

/**
 * The one place the app touches the map library.
 * Today it's react-native-maps with the platform default (Apple Maps on iPhone).
 * Switching to Google later means changing this file, not the screens.
 */
export const MapLayer = forwardRef<MapLayerHandle, MapLayerProps>(function MapLayer(
  { region, showsUserLocation, interactive = true, pins = [] },
  ref,
) {
  const map = useRef<MapView>(null);

  useImperativeHandle(ref, () => ({
    async coordinateAt(point) {
      try {
        const c = await map.current?.coordinateForPoint(point);
        return c ? { latitude: c.latitude, longitude: c.longitude } : null;
      } catch {
        return null;
      }
    },
  }));

  return (
    <MapView
      ref={map}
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
    >
      {pins.map((pin) => (
        <Marker
          key={pin.id}
          testID={`pin-${pin.id}`}
          coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
          anchor={{ x: 0.5, y: 0.5 }}
          opacity={pin.ghost ? GHOST_OPACITY : 1}
          tracksViewChanges={false}
        >
          <View
            style={[
              styles.pin,
              { backgroundColor: pin.color },
              pin.approximate && styles.approximate,
            ]}
          />
        </Marker>
      ))}
    </MapView>
  );
});

/** How see-through a ghost is. */
const GHOST_OPACITY = 0.4;

const styles = StyleSheet.create({
  pin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  approximate: { borderStyle: 'dashed' },
});
