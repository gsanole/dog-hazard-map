import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import type { Point, Region } from '@dog-hazard-map/core';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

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

/** A private dog-behavior log, drawn small so pins stay the focus. */
export interface MapLog {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
}

export interface MapLayerProps {
  /** Where the map looks. Leave out to use the provider's default view. */
  region?: Region;
  showsUserLocation: boolean;
  /** false freezes panning and zooming, e.g. while the radial menu is open. */
  interactive?: boolean;
  pins?: MapPin[];
  /** The behavior layer, when shown. */
  logs?: MapLog[];
  /** A pin was tapped. */
  onPinPress?: (id: string) => void;
}

export interface MapLayerHandle {
  /** The map coordinate under a point on screen, or null if the map can't say. */
  coordinateAt(point: Point): Promise<{ latitude: number; longitude: number } | null>;
  /** Moves the map so this spot is in the middle. */
  centerOn(spot: { latitude: number; longitude: number }): void;
}

/**
 * The one place the app touches the map library.
 * Today it's react-native-maps with the platform default (Apple Maps on iPhone).
 * Switching to Google later means changing this file, not the screens.
 */
export const MapLayer = forwardRef<MapLayerHandle, MapLayerProps>(function MapLayer(
  { region, showsUserLocation, interactive = true, pins = [], logs = [], onPinPress },
  ref,
) {
  const map = useRef<MapView>(null);
  const styles = useThemedStyles(makeStyles);
  const t = useTheme();

  useImperativeHandle(ref, () => ({
    async coordinateAt(point) {
      try {
        const c = await map.current?.coordinateForPoint(point);
        return c ? { latitude: c.latitude, longitude: c.longitude } : null;
      } catch {
        return null;
      }
    },
    centerOn(spot) {
      map.current?.animateCamera?.({ center: spot }, { duration: 300 });
    },
  }));

  return (
    <MapView
      ref={map}
      testID="map"
      userInterfaceStyle={t.scheme}
      accessibilityLabel="Map"
      accessibilityHint="Press and hold to log what you found, or use the Log here button."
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
          onPress={() => onPinPress?.(pin.id)}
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
      {logs.map((log) => (
        <Marker
          key={`log-${log.id}`}
          testID={`log-${log.id}`}
          coordinate={{ latitude: log.latitude, longitude: log.longitude }}
          anchor={{ x: 0.5, y: 0.5 }}
          title={log.label}
          tracksViewChanges={false}
        >
          <View style={styles.log} />
        </Marker>
      ))}
    </MapView>
  );
});

/** How see-through a ghost is. */
const GHOST_OPACITY = 0.4;

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  pin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: t.pinOutline,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  approximate: { borderStyle: 'dashed' },
  log: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: t.pinOutline,
    backgroundColor: t.category.behavior,
  },
});
