import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { behaviorLabel, pinFacts, regionAround, showFindingLocation, type Coordinates, type Point, type RadialPick, type Region, RADIAL_CATEGORIES } from '@dog-hazard-map/core';
import { useUserLocation } from '../location/useUserLocation';
import { FirstLaunch } from '../onboarding/FirstLaunch';
import { useOnboarding } from '../onboarding/useOnboarding';
import { MapLayer, type MapLayerHandle } from '../map/MapLayer';
import { LogHereButton, LogSheet } from '../log/LogSheet';
import { EmptyMapCard, MoveBar, PinSheet, SaveFailedCard } from '../pins/PinSheet';
import { SavedCard } from '../pins/SavedCard';
import { usePins } from '../pins/usePins';
import { RadialMenuOverlay } from '../radial/RadialMenuOverlay';
import { useRadialMenu } from '../radial/useRadialMenu';
import { DogLogButton, DogLogFilters } from '../behavior/BehaviorLayerControls';
import { useBehaviorLayer } from '../behavior/useBehaviorLayer';
import { SettingsButton, SettingsPanel } from '../settings/SettingsPanel';
import { useSettings } from '../settings/useSettings';
import { useServices } from '../services/AppServices';
import { useSync } from '../sync/useSync';
import { HeadsUpBanner, SignalBanner, WalkButton } from '../walk/WalkControls';
import { useNow } from '../hooks/useNow';
import { useWalkMode } from '../walk/useWalkMode';
import { INK, MUTED_INK, pinColor } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** How much ground the map shows around you, in meters. */
const VIEW_SPAN_METERS = 300;

export default function HomeScreen() {
  const styles = useThemedStyles(makeStyles);
  const t = useTheme();
  const firstLaunch = useOnboarding();
  const { permission, position, isFresh } = useUserLocation(firstLaunch.locationAllowed);
  const insets = useSafeAreaInsets();
  const services = useServices();
  const map = useRef<MapLayerHandle>(null);
  const window = useWindowDimensions();
  // The pin sheet, and move mode for the pin it shows.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  // Log here: the sheet, the spot picked on the map (null = your location), and spot-picking mode.
  const [logOpen, setLogOpen] = useState(false);
  const [logSpot, setLogSpot] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pickingSpot, setPickingSpot] = useState(false);
  // A save that failed, kept so Try again can repeat it exactly.
  const [failedSave, setFailedSave] = useState<{
    pick: RadialPick;
    latest: Coordinates | null;
    press: { latitude: number; longitude: number } | null;
    chosen: { latitude: number; longitude: number } | null;
  } | null>(null);
  // Sync needs usePins' reload, and usePins needs sync's request; refs join them.
  const requestSync = useRef<() => void>(() => {});
  // Bumped on every local change and sync, so the dog log re-reads.
  const [logsVersion, setLogsVersion] = useState(0);
  const { pins, justSaved, save, undo, addPhoto, applyChanges, clear, move, reportAgain, addPhotoTo, removePhoto, reload } = usePins(() => {
    setLogsVersion((v) => v + 1);
    requestSync.current();
  });
  const { status: syncStatus, stuckPhotos, request, retryPhotos } = useSync(() => {
    reload();
    setLogsVersion((v) => v + 1);
  });
  requestSync.current = request;
  const dogLog = useBehaviorLayer(logsVersion);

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

  /** Saves, or shows "Couldn't save that" with Try again. */
  const trySave = async (
    pick: RadialPick,
    fix: Coordinates | null,
    press: { latitude: number; longitude: number } | null,
    chosen: { latitude: number; longitude: number } | null = null,
  ) => {
    setFailedSave(null);
    try {
      const record = await save(pick, fix, press, chosen);
      if (record) walk.noteLog(record.kind === 'pin' ? record.pin : record.log);
    } catch {
      setFailedSave({ pick, latest: fix, press, chosen });
    }
  };

  const onPick = async (pick: RadialPick, pressedAt: Point) => {
    const press = await map.current?.coordinateAt(pressedAt) ?? null;
    await trySave(pick, latest.current, press);
  };
  const prefs = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const walk = useWalkMode(pins, isFresh ? position : null, applyChanges, prefs.settings);
  const { gesture, state: menu } = useRadialMenu(onPick);

  const selectedPin = selectedId ? pins.find((p) => p.id === selectedId) ?? null : null;

  /** Log here. With no location to log at, it starts by picking the spot. */
  const openLog = () => {
    setSelectedId(null);
    setLogSpot(null);
    setLogOpen(true);
    setPickingSpot(permission !== 'granted' || !position);
  };
  const closeLog = () => {
    setLogOpen(false);
    setPickingSpot(false);
    setLogSpot(null);
  };
  const useCenterAsSpot = async () => {
    const spot = await map.current?.coordinateAt({ x: window.width / 2, y: window.height / 2 });
    if (spot) setLogSpot(spot);
    setPickingSpot(false);
  };
  const logPick = async (pick: RadialPick) => {
    const chosen = logSpot;
    closeLog();
    await trySave(pick, latest.current, null, chosen);
  };

  /** Move mode's "Put it here": the pin goes to whatever is in the middle of the map. */
  const placeMovedPin = async () => {
    if (!selectedPin) return;
    const spot = await map.current?.coordinateAt({ x: window.width / 2, y: window.height / 2 });
    if (spot) await move(selectedPin, spot);
    setMoving(false);
  };

  // "Finding your location…": allowed, but no live fix after 15 seconds.
  const [allowedAt, setAllowedAt] = useState<number | null>(null);
  useEffect(() => {
    setAllowedAt(permission === 'granted' ? services.now() : null);
  }, [permission, services]);
  const searchClock = useNow(permission === 'granted' && !isFresh);
  const finding = showFindingLocation({ allowedAt, hasLiveFix: isFresh, now: searchClock });

  const mapPins = useMemo(
    () =>
      pins.map((p) => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        color: pinColor(p, t),
        approximate: p.approximate,
        ghost: p.state === 'ghost',
      })),
    [pins, t],
  );

  const mapLogs = useMemo(
    () => dogLog.logs.map((l) => ({ id: l.id, latitude: l.latitude, longitude: l.longitude, label: behaviorLabel(l.optionId) })),
    [dogLog.logs],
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
            logs={mapLogs}
            onPinPress={(id) => {
              setMoving(false);
              setSelectedId(id);
            }}
          />
        </View>
      </GestureDetector>

      {firstLaunch.locationPutOff && (
        <View style={[styles.card, { top: insets.top + 72 }]}>
          <Text style={styles.cardTitle}>Location is off for now</Text>
          <Text style={styles.cardBody}>Press where things are to log them. Turn on location for alerts on walks.</Text>
          <Pressable
            onPress={firstLaunch.turnOnLocation}
            accessibilityRole="button"
            accessibilityLabel="Turn on location"
            style={styles.cardButton}
          >
            <Text style={styles.cardButtonText}>Turn on location</Text>
          </Pressable>
        </View>
      )}

      {permission === 'denied' && (
        <View style={[styles.card, { top: insets.top + 12 }]} accessibilityRole="alert">
          <Text style={styles.cardTitle}>Location is off</Text>
          <Text style={styles.cardBody}>
            The map still works, but pins can't be placed where you are and heads-up alerts
            won't fire. Turn on location for Dog Hazard Map in Settings.
          </Text>
        </View>
      )}

      {syncStatus.state === 'not-synced' && (
        <View style={[styles.chip, { top: insets.top + 12 }]} accessibilityLiveRegion="polite">
          <Text style={styles.chipText}>Not synced · saved on this phone</Text>
        </View>
      )}

      {stuckPhotos > 0 && syncStatus.state !== 'not-synced' && (
        <Pressable
          onPress={() => {
            retryPhotos();
          }}
          accessibilityRole="button"
          accessibilityLabel="Retry photo upload"
          style={[styles.chip, styles.chipRow, { top: insets.top + 12 }]}
        >
          <Text style={styles.chipText}>
            {stuckPhotos === 1 ? "1 photo didn't upload" : `${stuckPhotos} photos didn't upload`}
          </Text>
          <Text style={[styles.chipText, styles.chipAction]}>Retry</Text>
        </Pressable>
      )}

      {walk.banner && <HeadsUpBanner message={walk.banner} topInset={insets.top} />}
      {walk.gpsPaused && !walk.banner && (
        <SignalBanner
          tone="warning"
          title="Waiting for GPS · alerts paused"
          body="Your signal is too weak to warn you about pins. Alerts come back on their own."
          topInset={insets.top}
        />
      )}
      {finding && !walk.gpsPaused && (
        <SignalBanner
          tone="info"
          title="Finding your location…"
          body="Pins go where you press until GPS finds you. Indoors this can take a while."
          topInset={insets.top}
        />
      )}

      {dogLog.shown && (
        <DogLogFilters filter={dogLog.filter} onRange={dogLog.setRange} onType={dogLog.toggleType} topInset={insets.top} />
      )}

      {!justSaved && menu.phase === 'closed' && !selectedPin && !logOpen && (
        <>
          <LogHereButton onPress={openLog} bottomInset={insets.bottom} />
          <WalkButton walking={walk.walking} onStart={walk.start} onStop={walk.stop} bottomInset={insets.bottom} />
          <DogLogButton shown={dogLog.shown} onPress={dogLog.toggle} bottomInset={insets.bottom} />
        </>
      )}

      {menu.phase === 'closed' && <SettingsButton onPress={() => setSettingsOpen(true)} topInset={insets.top} />}
      <SettingsPanel
        visible={settingsOpen}
        settings={prefs.settings}
        soundBlocked={prefs.soundBlocked}
        onStep={prefs.stepDistance}
        onType={prefs.setAlertType}
        onClose={() => setSettingsOpen(false)}
        onDeleteAll={async () => {
          await services.account.deleteAllData();
          setSelectedId(null);
          reload();
          setLogsVersion((v) => v + 1);
        }}
      />

      <RadialMenuOverlay state={menu} />

      {justSaved && menu.phase === 'closed' && (
        <SavedCard saved={justSaved} onUndo={undo} onAddPhoto={addPhoto} bottomInset={insets.bottom} />
      )}
      {pins.length === 0 && !justSaved && menu.phase === 'closed' && !firstLaunch.showFlow && (
        <EmptyMapCard topInset={insets.top} />
      )}

      {selectedPin && !moving && !justSaved && (
        <PinSheet
          pin={selectedPin}
          dialFt={prefs.settings.alertDistanceFt}
          bottomInset={insets.bottom}
          onClose={() => setSelectedId(null)}
          onClear={async () => {
            setSelectedId(null);
            await clear(selectedPin);
          }}
          onMove={() => {
            map.current?.centerOn(selectedPin);
            setMoving(true);
          }}
          onReportAgain={() => reportAgain(selectedPin)}
          onAddPhoto={(source) => addPhotoTo(selectedPin.id, source)}
          onRemovePhoto={() => removePhoto(selectedPin)}
        />
      )}
      {selectedPin && moving && (
        <MoveBar
          label={pinFacts(selectedPin, Date.now(), prefs.settings.alertDistanceFt).title}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onCancel={() => setMoving(false)}
          onPlace={placeMovedPin}
        />
      )}

      {logOpen && !pickingSpot && (
        <LogSheet
          bottomInset={insets.bottom}
          spotChosen={logSpot !== null}
          onChangeWhere={() => setPickingSpot(true)}
          onPick={logPick}
          onClose={closeLog}
        />
      )}
      {logOpen && pickingSpot && (
        <MoveBar
          label=""
          title="Choose where it is"
          hint="Drag the map to the spot"
          placeLabel="Use this spot"
          topInset={insets.top}
          bottomInset={insets.bottom}
          onCancel={() => {
            // With nowhere else to log, cancelling closes Log here.
            if (logSpot || (permission === 'granted' && position)) setPickingSpot(false);
            else closeLog();
          }}
          onPlace={useCenterAsSpot}
        />
      )}

      {failedSave && (
        <SaveFailedCard
          label={optionLabel(failedSave.pick)}
          bottomInset={insets.bottom}
          onDismiss={() => setFailedSave(null)}
          onRetry={() => trySave(failedSave.pick, failedSave.latest, failedSave.press, failedSave.chosen)}
        />
      )}

      {firstLaunch.showFlow && <FirstLaunch onFinish={firstLaunch.finish} />}
    </View>
  );
}

function optionLabel(pick: RadialPick): string {
  const category = RADIAL_CATEGORIES.find((c) => c.id === pick.categoryId);
  return category?.options.find((o) => o.id === pick.optionId)?.label ?? pick.optionId;
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  screen: { flex: 1 },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: t.surface,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    gap: 4,
  },
  chip: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: t.chipBg,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: t.chipText },
  chipRow: { flexDirection: 'row', gap: 10 },
  chipAction: { textDecorationLine: 'underline' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: t.ink },
  cardBody: { fontSize: 14, lineHeight: 20, color: t.muted },
  cardButton: {
    marginTop: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: t.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardButtonText: { color: t.onPrimary, fontSize: 15, fontWeight: '700' },
});
