import { createContext, useContext, type ReactNode } from 'react';
import type {
  BehaviorLogRepository,
  Haptics,
  LocationService,
  PinRepository,
} from '@dog-hazard-map/core';

/** Everything the screens need from the outside world. */
export interface AppServices {
  location: LocationService;
  pins: PinRepository;
  behaviorLogs: BehaviorLogRepository;
  haptics: Haptics;
  /** Current time in ms. Swappable so tests can control the clock. */
  now: () => number;
  /** A new unique ID for a pin or log, made on the phone. */
  newId: () => string;
  /** Runs one full sync with the server, or null when no server is set up. */
  sync: { run(): Promise<void> } | null;
}

const AppServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>;
}

export function useServices(): AppServices {
  const services = useContext(AppServicesContext);
  if (!services) throw new Error('useServices must be used inside an AppServicesProvider');
  return services;
}
