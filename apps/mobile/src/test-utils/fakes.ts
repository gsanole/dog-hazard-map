import { DEFAULT_SETTINGS, type OnboardingState, type Settings } from '@dog-hazard-map/core';
import type {
  BehaviorLog,
  BehaviorLogRepository,
  Coordinates,
  Haptics,
  LocationPermission,
  LocationService,
  PendingPhoto,
  Pin,
  PhotoQueue,
  PinRepository,
} from '@dog-hazard-map/core';

/** A fixed "now" for tests, so fixes and pins have predictable times. */
export const TEST_NOW = 1_767_000_000_000;

export function fix(latitude: number, longitude: number, overrides: Partial<Coordinates> = {}): Coordinates {
  return { latitude, longitude, accuracyMeters: 8, timestamp: TEST_NOW, ...overrides };
}

export type FakeLocationService = LocationService & {
  requestPermission: jest.Mock;
  getLastKnownPosition: jest.Mock;
  getCurrentPosition: jest.Mock;
  watchPosition: jest.Mock;
  /** Sends a new fix to everything watching, as if you walked somewhere. */
  moveTo(position: Coordinates): void;
};

export function fakeLocationService({
  permission = 'granted',
  current = fix(43, -88),
  lastKnown = null,
}: {
  permission?: LocationPermission;
  current?: Coordinates | null;
  lastKnown?: Coordinates | null;
} = {}): FakeLocationService {
  const watchers = new Set<(p: Coordinates) => void>();
  return {
    requestPermission: jest.fn().mockResolvedValue(permission),
    getLastKnownPosition: jest.fn().mockResolvedValue(lastKnown),
    getCurrentPosition: jest.fn().mockResolvedValue(current),
    watchPosition: jest.fn(async (onUpdate: (p: Coordinates) => void) => {
      watchers.add(onUpdate);
      return () => watchers.delete(onUpdate);
    }),
    moveTo(position) {
      watchers.forEach((w) => w(position));
    },
  };
}

/** Keeps pins in memory, like SQLite would, so tests can look inside. */
export class InMemoryPinRepository implements PinRepository {
  readonly pins = new Map<string, Pin>();
  constructor(initial: Pin[] = []) {
    initial.forEach((p) => this.pins.set(p.id, p));
  }
  save = jest.fn(async (pin: Pin) => {
    this.pins.set(pin.id, pin);
  });
  erase = jest.fn(async (id: string, _now: number) => {
    this.pins.delete(id);
  });
  listActive = jest.fn(async () =>
    [...this.pins.values()].filter((p) => !p.deleted && p.state !== 'cleared'),
  );
}

export class InMemoryBehaviorLogRepository implements BehaviorLogRepository {
  readonly logs = new Map<string, BehaviorLog>();
  constructor(initial: BehaviorLog[] = []) {
    initial.forEach((l) => this.logs.set(l.id, l));
  }
  listActive = jest.fn(async () => [...this.logs.values()].filter((l) => !l.deleted));
  save = jest.fn(async (log: BehaviorLog) => {
    this.logs.set(log.id, log);
  });
  erase = jest.fn(async (id: string, _now: number) => {
    this.logs.delete(id);
  });
}

export function fakeHaptics(): Haptics & { confirm: jest.Mock } {
  return { confirm: jest.fn() };
}

/** IDs that read clearly in test failures: id-1, id-2, ... */
export function sequentialIds() {
  let n = 0;
  return () => `id-${++n}`;
}

/** A camera that hands back `uri` (null = the person backed out). */
export function fakeCamera(uri: string | null = 'file:///cache/photo.jpg') {
  return { take: jest.fn(async (_source: 'camera' | 'library') => uri) };
}

export class InMemoryPhotoQueue implements PhotoQueue {
  readonly items = new Map<string, PendingPhoto>();
  add = jest.fn(async (p: PendingPhoto) => {
    this.items.set(p.pinId, p);
  });
  update = jest.fn(async (p: PendingPhoto) => {
    this.items.set(p.pinId, p);
  });
  list = jest.fn(async () => [...this.items.values()]);
  remove = jest.fn(async (pinId: string) => {
    this.items.delete(pinId);
  });
}

/** Records alerts instead of vibrating. `soundAllowed` is the answer to the notification prompt. */
export function fakeAlerts(soundAllowed = true) {
  return {
    fire: jest.fn((_message: string, _type: 'vibration' | 'sound' | 'both') => {}),
    allowSound: jest.fn(async () => soundAllowed),
  };
}

/** Settings kept in memory instead of on the phone. */
export class InMemorySettingsStore {
  saved: Settings | null;
  constructor(initial: Settings | null = null) {
    this.saved = initial;
  }
  load = jest.fn(async () => this.saved ?? DEFAULT_SETTINGS);
  save = jest.fn(async (s: Settings) => {
    this.saved = s;
  });
}

/** Records keep-awake calls instead of touching the real screen. */
export function fakeScreen() {
  return { keepAwake: jest.fn((_on: boolean) => {}) };
}

/** First-launch state in memory. Defaults to done, so most tests open straight on the map. */
export class InMemoryOnboardingStore {
  saved: OnboardingState | null;
  constructor(initial: OnboardingState | null = { done: true, locationLater: false }) {
    this.saved = initial;
  }
  load = jest.fn(async () => this.saved);
  save = jest.fn(async (s: OnboardingState) => {
    this.saved = s;
  });
}

/** Photo deletions in memory. */
export class InMemoryPhotoDeletionQueue {
  readonly items = new Map<string, { path: string; attempts: number; nextTryAt: number }>();
  add = jest.fn(async (path: string) => {
    if (!this.items.has(path)) this.items.set(path, { path, attempts: 0, nextTryAt: 0 });
  });
  list = jest.fn(async () => [...this.items.values()]);
  update = jest.fn(async (d: { path: string; attempts: number; nextTryAt: number }) => {
    this.items.set(d.path, d);
  });
  remove = jest.fn(async (path: string) => {
    this.items.delete(path);
  });
}

/** Stands in for deleting everything on the server and the phone. */
export function fakeAccount(fails = false) {
  return {
    deleteAllData: jest.fn(async () => {
      if (fails) throw new Error('offline');
    }),
  };
}
