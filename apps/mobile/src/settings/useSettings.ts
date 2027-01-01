import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, stepAlertDistance, type AlertType, type Settings } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

/** The app's settings: loaded once, saved on every change. */
export function useSettings() {
  const { settings: store, alerts } = useServices();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const current = useRef(settings);
  current.current = settings;

  useEffect(() => {
    let cancelled = false;
    store.load().then((loaded) => {
      if (!cancelled) setSettings(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const update = useCallback(
    (next: Settings) => {
      setSettings(next);
      store.save(next).catch(() => {});
    },
    [store],
  );

  const stepDistance = useCallback(
    (direction: 1 | -1) =>
      update({ ...current.current, alertDistanceFt: stepAlertDistance(current.current.alertDistanceFt, direction) }),
    [update],
  );

  /** Sound plays through a notification, so picking it asks for notification permission. */
  const setAlertType = useCallback(
    async (alertType: AlertType) => {
      update({ ...current.current, alertType });
      if (alertType === 'vibration') {
        setSoundBlocked(false);
        return;
      }
      setSoundBlocked(!(await alerts.allowSound()));
    },
    [update, alerts],
  );

  return { settings, stepDistance, setAlertType, soundBlocked };
}
