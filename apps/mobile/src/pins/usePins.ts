import { useCallback, useEffect, useRef, useState } from 'react';
import {
  QUICK_UNDO_MS,
  advancePins,
  applyBehavior,
  choosePinLocation,
  logForRepeatReport,
  recordFromPick,
  reportAggression,
  type BehaviorLog,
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
  /**
   * What else the save did: raised an existing aggressive pin, was a same-day
   * repeat, or refreshed/revived a pin near a behavior. `affected` is that pin
   * now; `previous` is how it was, so Undo can put it back.
   */
  effect?: 'raised' | 'already-today' | 'refreshed' | 'revived';
  affected?: Pin;
  previous?: Pin;
  /** A same-day repeat report, kept in the dog log instead (FR-18). */
  extraLog?: BehaviorLog;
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

      let saved: JustSaved;
      if (pick.categoryId === 'hazard' && pick.optionId === 'aggressive-animal') {
        // Near an existing aggressive pin this counts toward it (AC-K6, AC-K7).
        const id = services.newId();
        const report = reportAggression({ pins: pinsRef.current, location, id, now });
        const record = { kind: 'pin' as const, pin: report.pin };
        if (report.kind === 'new') {
          setPins((current) => [...current, report.pin]);
          await services.pins.save(report.pin);
          saved = { record, savedAt: now };
        } else if (report.kind === 'raised') {
          setPins((current) => replaceById(current, report.pin));
          await services.pins.save(report.pin);
          saved = { record, savedAt: now, effect: 'raised', affected: report.pin, previous: report.previous };
        } else {
          // No pin was made, so the log takes its id.
          const extraLog = logForRepeatReport({ location, id, now });
          await services.behaviorLogs.save(extraLog);
          saved = { record, savedAt: now, effect: 'already-today', affected: report.pin, extraLog };
        }
      } else {
        const record = recordFromPick({ pick, location, id: services.newId(), now });
        saved = { record, savedAt: now };
        if (record.kind === 'pin') {
          setPins((current) => [...current, record.pin]);
          await services.pins.save(record.pin);
        } else {
          await services.behaviorLogs.save(record.log);
          // A counting behavior refreshes or revives the nearest pin (AC-B4, AC-G4).
          const effect = applyBehavior({ pins: pinsRef.current, log: record.log, now });
          if (effect) {
            setPins((current) => replaceById(current, effect.pin));
            await services.pins.save(effect.pin);
            saved = {
              record,
              savedAt: now,
              effect: effect.previous.state === 'ghost' ? 'revived' : 'refreshed',
              affected: effect.pin,
              previous: effect.previous,
            };
          }
        }
      }
      const { record } = saved;
      services.haptics.confirm();
      onChangeRef.current();

      clearUndoTimer(undoTimer);
      setJustSaved(saved);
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
    const { record, previous, effect, extraLog } = justSaved;
    const now = services.now();
    if (effect === 'already-today') {
      if (extraLog) await services.behaviorLogs.erase(extraLog.id, now);
      onChangeRef.current();
      return;
    }
    // Put back a pin this save changed. A newer edit time makes the old version win on sync.
    if (previous) {
      const restored = { ...previous, updatedAt: now };
      setPins((current) => replaceById(current, restored));
      await services.pins.save(restored);
    }
    if (record.kind === 'pin' && effect !== 'raised') {
      setPins((current) => current.filter((p) => p.id !== record.pin.id));
      await services.photoQueue.remove(record.pin.id);
      await services.pins.erase(record.pin.id, now);
    } else if (record.kind === 'behavior') {
      await services.behaviorLogs.erase(record.log.id, now);
    }
    onChangeRef.current();
  }, [justSaved, services]);

  /** Saves pins changed elsewhere (ghost passes during a walk). Cleared ones leave the map. */
  const applyChanges = useCallback(
    async (changed: Pin[]) => {
      if (changed.length === 0) return;
      const byId = new Map(changed.map((p) => [p.id, p]));
      setPins((current) => current.map((p) => byId.get(p.id) ?? p).filter((p) => p.state !== 'cleared'));
      for (const pin of changed) await services.pins.save(pin);
      onChangeRef.current();
    },
    [services],
  );

  /** Re-reads pins from storage, e.g. after a sync brought new ones down. */
  const reload = useCallback(async () => {
    const loaded = await services.pins.listActive();
    setPins(loaded);
  }, [services.pins]);

  return { pins, justSaved, save, undo, addPhoto, applyChanges, reload };
}

function clearUndoTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = null;
}

function replaceById(list: Pin[], pin: Pin): Pin[] {
  return list.map((p) => (p.id === pin.id ? pin : p));
}

/** Pins from storage plus any saved before storage finished loading. */
function mergeById(loaded: Pin[], current: Pin[]): Pin[] {
  const ids = new Set(loaded.map((p) => p.id));
  return [...loaded, ...current.filter((p) => !ids.has(p.id))];
}
