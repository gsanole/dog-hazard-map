import { useCallback, useEffect, useMemo, useState } from 'react';
import { filterLogs, type BehaviorLog, type LogFilter, type LogRange } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

/**
 * The private dog-behavior layer: hidden by default, one tap shows it (AC-B2).
 * Re-reads the logs whenever `version` changes (a save, an undo, a sync).
 */
export function useBehaviorLayer(version: number) {
  const { behaviorLogs, now } = useServices();
  const [shown, setShown] = useState(false);
  const [all, setAll] = useState<BehaviorLog[]>([]);
  const [filter, setFilter] = useState<LogFilter>({ range: 'all', types: null });

  useEffect(() => {
    if (!shown) return;
    let cancelled = false;
    behaviorLogs.listActive().then((loaded) => {
      if (!cancelled) setAll(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [shown, version, behaviorLogs]);

  const toggle = useCallback(() => setShown((s) => !s), []);
  const setRange = useCallback((range: LogRange) => setFilter((f) => ({ ...f, range })), []);
  /** Picking types narrows to them; un-picking the last one shows every type again. */
  const toggleType = useCallback(
    (type: string) =>
      setFilter((f) => {
        const current = f.types ?? [];
        const next = current.includes(type) ? current.filter((t) => t !== type) : [...current, type];
        return { ...f, types: next.length === 0 ? null : next };
      }),
    [],
  );

  const logs = useMemo(() => (shown ? filterLogs(all, filter, now()) : []), [shown, all, filter, now]);

  return { shown, toggle, filter, setRange, toggleType, logs };
}
