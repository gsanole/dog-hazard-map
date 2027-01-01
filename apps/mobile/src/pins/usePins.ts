import { useCallback, useEffect, useRef, useState } from 'react';
import {
  QUICK_UNDO_MS,
  advancePins,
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
  /** The camera or photo picker is open; the card waits for it. */
  takingPhoto?: boolean;
  photoAdded?: boolean;
}

/** How often live pins are checked for expiry while the app is open. */
const EXPIRY_CHECK_MS = 60_000;

/**
 * Loads the saved pins, saves new picks, and handles the 5-second quick undo.
 * Turns expired pins into ghosts on load and once a minute after.
 * Saving happens on the phone only, so it never waits on the network.
 */
export function usePins(onChange: () => void = () => {}) {
  const services = useServices();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [pins, setPins] = useState<Pin[]>([]);
  const [justSaved, setJustSaved] = useState<JustSaved | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pinsRef = useRef<Pin[]>([]);
  pinsRef.current = pins;

  useEffect(() => {
    let cancelled = false;

    const advance = async (list: Pin[]) => {
      const { changed } = advancePins(list, services.now());
      if (changed.length === 0) return;
      const byId = new Map(changed.map((p) => [p.id, p]));
      if (!cancelled) setPins((current) => current.map((p) => byId.get(p.id) ?? p));
      for (const pin of changed) await services.pins.save(pin);
      onChangeRef.current();
    };

    services.pins.listActive().then((loaded) => {
      if (cancelled) return;
      setPins((current) => mergeById(loaded, current));
      advance(loaded);
    });
    const timer = setInterval(() => advance(pinsRef.current), EXPIRY_CHECK_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [services]);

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
      onChangeRef.current();

      clearUndoTimer(undoTimer);
      setJustSaved({ record, savedAt: now });
      undoTimer.current = setTimeout(() => setJustSaved(null), QUICK_UNDO_MS);
      return record;
    },
    [services],
  );

  /**
   * Adds a photo to the pin just saved. The Undo card stays up while the camera
   * is open, then gets a fresh 5 seconds. The photo only queues here; it
   * uploads during sync, after its pin is on the server.
   */
  const addPhoto = useCallback(
    async (source: 'camera' | 'library') => {
      const current = justSaved;
      if (!current || current.record.kind !== 'pin') return;
      const pinId = current.record.pin.id;
      clearUndoTimer(undoTimer);
      setJustSaved({ ...current, takingPhoto: true });

      let uri: string | null = null;
      try {
        uri = await services.camera.take(source);
      } catch {
        uri = null;
      }
      if (uri) await services.photoQueue.add({
          pinId,
          localUri: uri,
          attempts: 0,
          nextTryAt: 0,
          rejections: 0,
          stuck: false,
          lastError: null,
        });

      const restarted = { ...current, savedAt: services.now(), takingPhoto: false, photoAdded: !!uri || current.photoAdded };
      setJustSaved(restarted);
      undoTimer.current = setTimeout(() => setJustSaved(null), QUICK_UNDO_MS);
      if (uri) onChangeRef.current();
    },
    [justSaved, services],
  );

  const undo = useCallback(async () => {
    if (!justSaved) return;
    clearUndoTimer(undoTimer);
    setJustSaved(null);
    const { record } = justSaved;
    if (record.kind === 'pin') {
      setPins((current) => current.filter((p) => p.id !== record.pin.id));
      await services.photoQueue.remove(record.pin.id);
      await services.pins.erase(record.pin.id, services.now());
    } else {
      await services.behaviorLogs.erase(record.log.id, services.now());
    }
    onChangeRef.current();
  }, [justSaved, services]);

  /** Re-reads pins from storage, e.g. after a sync brought new ones down. */
  const reload = useCallback(async () => {
    const loaded = await services.pins.listActive();
    setPins(loaded);
  }, [services.pins]);

  return { pins, justSaved, save, undo, addPhoto, reload };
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
