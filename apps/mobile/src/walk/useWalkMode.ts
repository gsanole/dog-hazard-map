import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  alertMessage,
  checkPosition,
  gpsPaused as isGpsPaused,
  isUsableFix,
  initialWalkState,
  noteLog as noteLogIn,
  type Coordinates,
  type Pin,
  type Settings,
} from '@dog-hazard-map/core';
import { useNow } from '../hooks/useNow';
import { useServices } from '../services/AppServices';

/** How long the heads-up banner stays after the last alert. */
const BANNER_MS = 6_000;

/**
 * Walk mode: while it's on, every new location reading is checked against the
 * pins, and coming into range gives a heads-up (banner + vibration). Works
 * with the app open; background alerts come with a later step.
 */
export function useWalkMode(
  pins: Pin[],
  position: Coordinates | null,
  onPinsChanged: (changed: Pin[]) => void = () => {},
  settings: Settings = DEFAULT_SETTINGS,
) {
  const { alerts, screen, now } = useServices();
  const [walking, setWalking] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const state = useRef(initialWalkState);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const onPinsChangedRef = useRef(onPinsChanged);
  onPinsChangedRef.current = onPinsChanged;
  const walkingRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // For "Waiting for GPS · alerts paused".
  const walkingSince = useRef(0);
  const lastUsableAt = useRef<number | null>(null);
  const [latest, setLatest] = useState<Coordinates | null>(null);
  const clock = useNow(walking);
  const paused = walking && isGpsPaused({ latest, lastUsableAt: lastUsableAt.current, walkingSince: walkingSince.current, now: clock });
  const wasPaused = useRef(false);

  const check = useCallback(
    (fix: Coordinates) => {
      const result = checkPosition({
        state: state.current,
        pins: pinsRef.current,
        fix,
        dialFt: settingsRef.current.alertDistanceFt,
        now: now(),
      });
      state.current = result.state;
      // Ghosts weakened by an ignored pass (FR-16).
      if (result.changedPins.length > 0) onPinsChangedRef.current(result.changedPins);
      if (!result.alert) return;

      const byId = new Map(pinsRef.current.map((p) => [p.id, p]));
      const inGroup = result.alert.pinIds.map((id) => byId.get(id)).filter((p): p is Pin => !!p);
      const message = alertMessage(inGroup);
      setBanner(message);
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
      bannerTimer.current = setTimeout(() => setBanner(null), BANNER_MS);
      if (result.buzz) alerts.fire(message, settingsRef.current.alertType);
    },
    [alerts, now],
  );

  // Each new reading while walking. Starting a walk checks the current spot straight away.
  useEffect(() => {
    if (!walking || !position) return;
    setLatest(position);
    if (isUsableFix(position)) lastUsableAt.current = now();
    check(position);
  }, [walking, position, check, now]);

  // One buzz when alerts pause, so you notice even with the phone in a pocket.
  useEffect(() => {
    if (paused && !wasPaused.current) alerts.fire('Alerts paused: waiting for GPS', settingsRef.current.alertType);
    wasPaused.current = paused;
  }, [paused, alerts]);

  // The screen stays on while walking; a locked phone would pause the alerts.
  useEffect(() => {
    if (!walking) return;
    screen.keepAwake(true);
    return () => screen.keepAwake(false);
  }, [walking, screen]);

  useEffect(
    () => () => {
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
    },
    [],
  );

  const start = useCallback(() => {
    state.current = initialWalkState;
    walkingSince.current = now();
    lastUsableAt.current = null;
    setLatest(null);
    wasPaused.current = false;
    walkingRef.current = true;
    setWalking(true);
  }, [now]);

  const stop = useCallback(() => {
    walkingRef.current = false;
    setWalking(false);
    setBanner(null);
  }, []);

  /** Something was logged here; ghosts being passed nearby weren't ignored. */
  const noteLog = useCallback((where: { latitude: number; longitude: number }) => {
    if (walkingRef.current) state.current = noteLogIn(state.current, where);
  }, []);

  return { walking, banner, gpsPaused: paused, start, stop, noteLog };
}
