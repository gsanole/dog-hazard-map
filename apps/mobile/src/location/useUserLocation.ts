import { useEffect, useState } from 'react';
import type { Coordinates, LocationPermission } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

export interface UserLocation {
  /** null until the user has answered the permission prompt. */
  permission: LocationPermission | null;
  /** The newest position we have, or null. */
  position: Coordinates | null;
  /** true once position comes from live GPS, not the phone's cache. */
  isFresh: boolean;
}

/**
 * Once `enabled` (after the first-launch flow, unless location was put off),
 * asks for location permission once. If allowed, shows the phone's last known
 * position straight away, switches to a fresh GPS fix when it arrives, then
 * keeps following you as you move.
 */
export function useUserLocation(enabled = true): UserLocation {
  const { location } = useServices();
  const [state, setState] = useState<UserLocation>({ permission: null, position: null, isFresh: false });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stopWatching: (() => void) | null = null;

    (async () => {
      const permission = await location.requestPermission();
      if (cancelled) return;
      setState({ permission, position: null, isFresh: false });
      if (permission !== 'granted') return;

      const lastKnown = await location.getLastKnownPosition();
      if (cancelled) return;
      if (lastKnown) setState({ permission, position: lastKnown, isFresh: false });

      const fresh = await location.getCurrentPosition();
      if (cancelled) return;
      if (fresh) setState({ permission, position: fresh, isFresh: true });

      const stop = await location.watchPosition((position) => {
        if (!cancelled) setState({ permission, position, isFresh: true });
      });
      if (cancelled) stop();
      else stopWatching = stop;
    })();

    return () => {
      cancelled = true;
      stopWatching?.();
    };
  }, [location, enabled]);

  return state;
}
