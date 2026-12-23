import { createContext, useContext, type ReactNode } from 'react';
import type { LocationService } from '@dog-hazard-map/core';

const LocationServiceContext = createContext<LocationService | null>(null);

/** Puts a LocationService within reach of every screen below it. */
export function LocationServiceProvider({
  service,
  children,
}: {
  service: LocationService;
  children: ReactNode;
}) {
  return (
    <LocationServiceContext.Provider value={service}>{children}</LocationServiceContext.Provider>
  );
}

export function useLocationService(): LocationService {
  const service = useContext(LocationServiceContext);
  if (!service) {
    throw new Error('useLocationService must be used inside a LocationServiceProvider');
  }
  return service;
}
