import { useCallback, useEffect, useRef, useState } from 'react';
import {
  QUICK_UNDO_MS,
  choosePinLocation,
  recordFromPick,
  type Coordinates,
  type Pin,
  type RadialPick,
  type SavedRecord,
} from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

export interface JustSaved {
  record: SavedRecord;
  savedAt: number;
}

/**
 * Loads the saved pins, saves new picks, and handles the 5-second quick undo.
 * Saving happens on the phone only, so it never waits on the network.
 */
export function usePins() {
  const services = useServices();
  const [pins, setPins] = useState<Pin[]>([]);
  const [justSaved, setJustSaved] = useState<JustSaved | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    services.pins.listActive().then((loaded) => {
      if (!cancelled) setPins((current) => mergeById(loaded, current));
    });
    return () => {
      cancelled = true;
    };
  }, [services.pins]);

  useEffect(() => () => clearUndoTimer(undoTimer), []);

  const save = useCallback(
    async (
      pick: RadialPick,
      latest: Coordinates | null,
      press: { latitude: number; longitude: number } | null,
    ) => {
      const now = services.now();
      const location = choosePinLocation({ latest, press, now });
      if (!location) return null;

      const record = recordFromPick({ pick, location, id: services.newId(), now });
      if (record.kind === 'pin') {
        setPins((current) => [...current, record.pin]);
        await services.pins.save(record.pin);
      } else {
        await services.behaviorLogs.save(record.log);
      }
      services.haptics.confirm();

      clearUndoTimer(undoTimer);
      setJustSaved({ record, savedAt: now });
      undoTimer.current = setTimeout(() => setJustSaved(null), QUICK_UNDO_MS);
      return record;
    },
    [services],
  );

  const undo = useCallback(async () => {
    if (!justSaved) return;
    clearUndoTimer(undoTimer);
    setJustSaved(null);
    const { record } = justSaved;
    if (record.kind === 'pin') {
      setPins((current) => current.filter((p) => p.id !== record.pin.id));
      await services.pins.erase(record.pin.id);
    } else {
      await services.behaviorLogs.erase(record.log.id);
    }
  }, [justSaved, services]);

  return { pins, justSaved, save, undo };
}

function clearUndoTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = null;
}

/** Pins from storage plus any saved before storage finished loading. */
function mergeById(loaded: Pin[], current: Pin[]): Pin[] {
  const ids = new Set(loaded.map((p) => p.id));
  return [...loaded, ...current.filter((p) => !ids.has(p.id))];
}
