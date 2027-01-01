import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { afterSyncAttempt, initialSyncStatus, type SyncStatus } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

/**
 * Keeps the phone and the server in step: syncs when the app opens, when it
 * comes back to the front, and whenever `request()` is called (after a save).
 * Failed syncs retry with growing gaps; after 5 in a row it stops and reports
 * "not-synced" until the next request. `onSynced` runs after each success.
 */
export function useSync(onSynced: () => void) {
  const { sync, now } = useServices();
  const [status, setStatus] = useState<SyncStatus>(initialSyncStatus);

  const statusRef = useRef(status);
  const running = useRef(false);
  const again = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;
  const alive = useRef(true);

  const run = useCallback(async () => {
    if (!sync) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;

    let ok = true;
    try {
      await sync.run();
    } catch {
      ok = false;
    }
    running.current = false;
    if (!alive.current) return;

    const next = afterSyncAttempt(statusRef.current, { ok }, now());
    statusRef.current = next;
    setStatus(next);
    if (ok) onSyncedRef.current();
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
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      alive.current = false;
      sub.remove();
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [run]);

  return { status, request: run };
}
