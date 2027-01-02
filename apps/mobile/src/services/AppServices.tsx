import { createContext, useContext, type ReactNode } from 'react';
import type {
  BehaviorLogRepository,
  Haptics,
  LocationService,
  PhotoDeletionQueue,
  PhotoQueue,
  Pin,
  PinRepository,
  AlertType,
  OnboardingState,
  Settings,
} from '@dog-hazard-map/core';

export type { AlertType };

/** Vibrates and/or plays a sound for a heads-up. */
export interface AlertOutput {
  fire(message: string, type: AlertType): void;
  /** Asks to play alert sounds (they go through notifications). true if allowed. */
  allowSound(): Promise<boolean>;
}

/** Remembers the first-launch flow between launches. null = never finished. */
export interface OnboardingStore {
  load(): Promise<OnboardingState | null>;
  save(state: OnboardingState): Promise<void>;
}

/** Where settings live between launches. */
export interface SettingsStore {
  load(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}

/** Takes or picks a photo and returns the shrunk file, or null if the person backed out. */
export interface PhotoCamera {
  take(source: 'camera' | 'library'): Promise<string | null>;
}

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
  alerts: AlertOutput;
  settings: SettingsStore;
  onboarding: OnboardingStore;
  /** Keeps the screen from locking (during a walk, so alerts keep working). */
  screen: { keepAwake(on: boolean): void };
  camera: PhotoCamera;
  /** Where to load a pin's photo from: the copy on the phone, else the uploaded one. null = none. */
  photoSource(pin: Pin): Promise<{ uri: string; headers?: Record<string, string> } | null>;
  /** Delete my data: everything on the server and this phone. Throws if the server couldn't. */
  account: { deleteAllData(): Promise<void> };
  /** Photo files to delete from storage. */
  photoDeletions: PhotoDeletionQueue;
  /** Photos waiting to upload. */
  photoQueue: PhotoQueue;
  /** Runs one full sync with the server, or null when no server is set up. */
  /**
   * One full sync. `retryStuck` also retries stuck photos now. It may ask to be
   * run again at `wakeAt` (a waiting photo's retry time) and says how many photos are stuck.
   */
  sync: {
    run(options?: { retryStuck?: boolean }): Promise<{ wakeAt: number | null; stuckPhotos?: number } | void>;
  } | null;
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
