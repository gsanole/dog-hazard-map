import { useEffect, useState } from 'react';
import { useServices } from '../services/AppServices';

/** The current time, re-read every second while `active`, for "after N seconds" states. */
export function useNow(active: boolean): number {
  const { now } = useServices();
  const [time, setTime] = useState(now);
  useEffect(() => {
    if (!active) return;
    setTime(now());
    const id = setInterval(() => setTime(now()), 1_000);
    return () => clearInterval(id);
  }, [active, now]);
  return time;
}
