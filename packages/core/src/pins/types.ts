import type { CategoryId } from '../radial/catalog';

/** Where a pin or log sits, and how much to trust it. */
export interface PinLocation {
  latitude: number;
  longitude: number;
  /** Radius of uncertainty in meters, or null if unknown. */
  accuracyMeters: number | null;
  /** true when the spot may be off and is worth a drag to fix. */
  approximate: boolean;
}

export type PinState = 'live' | 'ghost' | 'cleared';

/** A Found or Hazard pin. Pins and ghosts share this shape; `state` says which. */
export interface Pin extends PinLocation {
  id: string;
  categoryId: Extract<CategoryId, 'found' | 'hazard'>;
  optionId: string;
  createdAt: number;
  updatedAt: number;
  /** When the live pin turns into a ghost. Set by the expiry rules. */
  expiresAt: number | null;
  state: PinState;
  ghostStrength: number | null;
  lastGhostPassAt: number | null;
  /** 0 to 9 for aggressive animals, otherwise null. */
  aggressionLevel: number | null;
  /** Soft delete, so a stale copy can't bring the pin back during sync. */
  deleted: boolean;
}

/** A private Dog behavior log. Never expires, never shared. */
export interface BehaviorLog extends PinLocation {
  id: string;
  optionId: string;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
}

/** Where pins are kept. The app plugs in SQLite; tests plug in an in-memory fake. */
export interface PinRepository {
  save(pin: Pin): Promise<void>;
  /** Removes a pin completely, leaving no record. Only for the quick undo. */
  erase(id: string): Promise<void>;
  /** Pins to show on the map: not deleted, not cleared. */
  listActive(): Promise<Pin[]>;
}

/** Where behavior logs are kept. */
export interface BehaviorLogRepository {
  save(log: BehaviorLog): Promise<void>;
  /** Removes a log completely, leaving no record. Only for the quick undo. */
  erase(id: string): Promise<void>;
}
