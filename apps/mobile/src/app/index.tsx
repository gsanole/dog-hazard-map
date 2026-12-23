import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIAL_CATEGORIES, regionAround, type RadialPick } from '@dog-hazard-map/core';
import { useUserLocation } from '../location/useUserLocation';
import { MapLayer } from '../map/MapLayer';
import { RadialMenuOverlay } from '../radial/RadialMenuOverlay';
import { useRadialMenu } from '../radial/useRadialMenu';
import { INK, MUTED_INK } from '../theme/colors';

/** How much ground the map shows around you, in meters. */
const VIEW_SPAN_METERS = 300;
/** How long the "Picked" message stays up, in ms. */
const PICKED_MESSAGE_MS = 3000;

export default function HomeScreen() {
  const { permission, position } = useUserLocation();
  const insets = useSafeAreaInsets();
  const region = position ? regionAround(position, VIEW_SPAN_METERS) : undefined;

  const [lastPick, setLastPick] = useState<RadialPick | null>(null);
  const { gesture, state: menu } = useRadialMenu(setLastPick);

  useEffect(() => {
    if (!lastPick) return;
    const timer = setTimeout(() => setLastPick(null), PICKED_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [lastPick]);

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={gesture}>
        <View style={styles.screen} collapsable={false}>
          <MapLayer
            region={region}
            showsUserLocation={permission === 'granted'}
            interactive={menu.phase === 'closed'}
          />
        </View>
      </GestureDetector>

      {permission === 'denied' && (
        <View style={[styles.card, { top: insets.top + 12 }]} accessibilityRole="alert">
          <Text style={styles.cardTitle}>Location is off</Text>
          <Text style={styles.cardBody}>
            The map still works, but pins can't be placed where you are and heads-up alerts
            won't fire. Turn on location for Dog Hazard Map in Settings.
          </Text>
        </View>
      )}

      <RadialMenuOverlay state={menu} />

      {lastPick && (
        <View
          style={[styles.card, styles.picked, { bottom: insets.bottom + 24 }]}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.cardTitle}>Picked: {describePick(lastPick)}</Text>
          <Text style={styles.cardBody}>Saving pins comes in the next milestone.</Text>
        </View>
      )}
    </View>
  );
}

function describePick(pick: RadialPick): string {
  const category = RADIAL_CATEGORIES.find((c) => c.id === pick.categoryId);
  const option = category?.options.find((o) => o.id === pick.optionId);
  return `${category?.label ?? pick.categoryId} › ${option?.label ?? pick.optionId}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  card: {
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
  picked: { top: undefined },
  cardTitle: { fontSize: 16, fontWeight: '700', color: INK },
  cardBody: { fontSize: 14, lineHeight: 20, color: MUTED_INK },
});
