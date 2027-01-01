import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { regionAround, type Point, type RadialPick, type Region } from '@dog-hazard-map/core';
import { useUserLocation } from '../location/useUserLocation';
import { MapLayer, type MapLayerHandle } from '../map/MapLayer';
import { SavedCard } from '../pins/SavedCard';
import { usePins } from '../pins/usePins';
import { RadialMenuOverlay } from '../radial/RadialMenuOverlay';
import { useRadialMenu } from '../radial/useRadialMenu';
import { INK, MUTED_INK, pinColor } from '../theme/colors';

/** How much ground the map shows around you, in meters. */
const VIEW_SPAN_METERS = 300;

export default function HomeScreen() {
  const { permission, position, isFresh } = useUserLocation();
  const insets = useSafeAreaInsets();
  const map = useRef<MapLayerHandle>(null);
  const { pins, justSaved, save, undo } = usePins();

  // Centre on you as positions arrive, until the first live GPS fix.
  // After that, leave the map where you put it.
  const [region, setRegion] = useState<Region | undefined>(undefined);
  const centredOnFresh = useRef(false);
  useEffect(() => {
    if (!position || centredOnFresh.current) return;
    setRegion(regionAround(position, VIEW_SPAN_METERS));
    if (isFresh) centredOnFresh.current = true;
  }, [position, isFresh]);

  // The newest fix, read at the moment of saving.
  const latest = useRef(position);
  latest.current = position;

  const onPick = async (pick: RadialPick, pressedAt: Point) => {
    const press = await map.current?.coordinateAt(pressedAt) ?? null;
    await save(pick, latest.current, press);
  };
  const { gesture, state: menu } = useRadialMenu(onPick);

  const mapPins = useMemo(
    () =>
      pins.map((p) => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        color: pinColor(p),
        approximate: p.approximate,
        ghost: p.state === 'ghost',
      })),
    [pins],
  );

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={gesture}>
        <View style={styles.screen} collapsable={false}>
          <MapLayer
            ref={map}
            region={region}
            showsUserLocation={permission === 'granted'}
            pins={mapPins}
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

      {justSaved && menu.phase === 'closed' && (
        <SavedCard saved={justSaved} onUndo={undo} bottomInset={insets.bottom} />
      )}
    </View>
  );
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
  cardTitle: { fontSize: 16, fontWeight: '700', color: INK },
  cardBody: { fontSize: 14, lineHeight: 20, color: MUTED_INK },
});
