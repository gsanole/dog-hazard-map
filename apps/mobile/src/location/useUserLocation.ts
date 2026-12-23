import { useEffect, useState } from 'react';
import type { Coordinates, LocationPermission } from '@dog-hazard-map/core';
import { useLocationService } from './LocationServiceContext';

export interface UserLocation {
  /** null until the user has answered the permission prompt. */
  permission: LocationPermission | null;
  /** null until a fix arrives, or if there is none. */
  position: Coordinates | null;
}

/** Asks for location permission once, then reads the current position. */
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

      const position = await service.getCurrentPosition();
      if (cancelled) return;
      setState({ permission, position });
    })();

    return () => {
      cancelled = true;
    };
  }, [service]);

  return state;
}
