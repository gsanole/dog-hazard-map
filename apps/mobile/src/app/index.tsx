import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { regionAround } from '@dog-hazard-map/core';
import { useUserLocation } from '../location/useUserLocation';
import { MapLayer } from '../map/MapLayer';

/** How much ground the map shows around you, in meters. */
const VIEW_SPAN_METERS = 300;

export default function HomeScreen() {
  const { permission, position } = useUserLocation();
  const insets = useSafeAreaInsets();
  const region = position ? regionAround(position, VIEW_SPAN_METERS) : undefined;

  return (
    <View style={styles.screen}>
      <MapLayer region={region} showsUserLocation={permission === 'granted'} />

      {permission === 'denied' && (
        <View style={[styles.banner, { top: insets.top + 12 }]} accessibilityRole="alert">
          <Text style={styles.bannerTitle}>Location is off</Text>
          <Text style={styles.bannerBody}>
            The map still works, but pins can't be placed where you are and heads-up alerts
            won't fire. Turn on location for Dog Hazard Map in Settings.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    gap: 4,
  },
  bannerTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  bannerBody: { fontSize: 14, lineHeight: 20, color: '#475569' },
});
