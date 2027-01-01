import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { afterSyncAttempt, initialSyncStatus, type SyncStatus } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

/**
 * Keeps the phone and the server in step: syncs when the app opens, when it
 * comes back to the front, and whenever `request()` is called (after a save).
 * Failed syncs retry with growing gaps; after 5 in a row it stops and reports
 * "not-synced" until the next request. `onSynced` runs after each success.
 * A sync can also ask to run again later (a photo waiting to retry); a timer
 * wakes it then, so nothing sits waiting for the app to be reopened.
 */
export function useSync(onSynced: () => void) {
  const { sync, now } = useServices();
  const [status, setStatus] = useState<SyncStatus>(initialSyncStatus);
  const [stuckPhotos, setStuckPhotos] = useState(0);
  const retryStuckNext = useRef(false);

  const statusRef = useRef(status);
  const running = useRef(false);
  const again = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;
  const alive = useRef(true);

  const run = useCallback(async (options: { retryStuck?: boolean } = {}) => {
    if (!sync) return;
    if (options.retryStuck) retryStuckNext.current = true;
    if (running.current) {
      again.current = true;
      return;
    }
    const retryStuck = retryStuckNext.current;
    retryStuckNext.current = false;
    running.current = true;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;

    if (wakeTimer.current) clearTimeout(wakeTimer.current);
    wakeTimer.current = null;

    let ok = true;
    let wakeAt: number | null = null;
    try {
      const result = await sync.run(retryStuck ? { retryStuck: true } : undefined);
      wakeAt = result?.wakeAt ?? null;
      if (alive.current && typeof result?.stuckPhotos === 'number') setStuckPhotos(result.stuckPhotos);
    } catch {
      ok = false;
    }
    running.current = false;
    if (!alive.current) return;

    const next = afterSyncAttempt(statusRef.current, { ok }, now());
    statusRef.current = next;
    setStatus(next);
    if (ok) onSyncedRef.current();
    if (wakeAt !== null) {
      wakeTimer.current = setTimeout(() => run(), Math.max(0, wakeAt - now()));
    }
    if (next.retryAt !== null) {
      retryTimer.current = setTimeout(() => run(), Math.max(0, next.retryAt - now()));
    }
    if (again.current) {
      again.current = false;
      run();
    }
  }, [sync, now]);

  useEffect(() => {
    alive.current = true;
    // Opening the app is also when stuck photos get another go.
    run({ retryStuck: true });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run({ retryStuck: true });
    });
    return () => {
      alive.current = false;
      sub.remove();
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (wakeTimer.current) clearTimeout(wakeTimer.current);
    };
  }, [run]);

    const request = useCallback(() => run(), [run]);
  const retryPhotos = useCallback(() => run({ retryStuck: true }), [run]);
  return { status, stuckPhotos, request, retryPhotos };
}
