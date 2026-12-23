import { useEffect, useState } from 'react';
import type { Coordinates, LocationPermission } from '@dog-hazard-map/core';
import { useLocationService } from './LocationServiceContext';

export interface UserLocation {
  /** null until the user has answered the permission prompt. */
  permission: LocationPermission | null;
  /** null until a fix arrives, or if there is none. */
  position: Coordinates | null;
}

/**
 * Asks for location permission once. If allowed, shows the phone's last known
 * position straight away, then switches to a fresh GPS fix when it arrives.
 */
export function useUserLocation(): UserLocation {
  const service = useLocationService();
  const [state, setState] = useState<UserLocation>({ permission: null, position: null });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const permission = await service.requestPermission();
      if (cancelled) return;
      setState({ permission, position: null });
      if (permission !== 'granted') return;

      const lastKnown = await service.getLastKnownPosition();
      if (cancelled) return;
      if (lastKnown) setState({ permission, position: lastKnown });

      const fresh = await service.getCurrentPosition();
      if (cancelled || !fresh) return;
      setState({ permission, position: fresh });
    })();

    return () => {
      cancelled = true;
    };
  }, [service]);

  return state;
}
