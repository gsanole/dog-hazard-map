import type { BehaviorLog, Pin } from '@dog-hazard-map/core';

/** A pins table row, as SQLite returns it. */
export interface PinRow {
  id: string;
  category_id: string;
  option_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  approximate: number;
  created_at: number;
  updated_at: number;
  expires_at: number | null;
  state: string;
  ghost_strength: number | null;
  last_ghost_pass_at: number | null;
  aggression_level: number | null;
  last_report_at: number | null;
  aggression_decay_from: number | null;
  photo_path: string | null;
  deleted: number;
}

export interface BehaviorLogRow {
  id: string;
  option_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  approximate: number;
  created_at: number;
  updated_at: number;
  deleted: number;
}

export function pinToRow(pin: Pin): PinRow {
  return {
    id: pin.id,
    category_id: pin.categoryId,
    option_id: pin.optionId,
    latitude: pin.latitude,
    longitude: pin.longitude,
    accuracy_m: pin.accuracyMeters,
    approximate: pin.approximate ? 1 : 0,
    created_at: pin.createdAt,
    updated_at: pin.updatedAt,
    expires_at: pin.expiresAt,
    state: pin.state,
    ghost_strength: pin.ghostStrength,
    last_ghost_pass_at: pin.lastGhostPassAt,
    aggression_level: pin.aggressionLevel,
    last_report_at: pin.lastReportAt,
    aggression_decay_from: pin.aggressionDecayFrom,
    photo_path: pin.photoPath,
    deleted: pin.deleted ? 1 : 0,
  };
}

export function rowToPin(row: PinRow): Pin {
  return {
    id: row.id,
    categoryId: row.category_id as Pin['categoryId'],
    optionId: row.option_id,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracyMeters: row.accuracy_m,
    approximate: row.approximate === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
    state: row.state as Pin['state'],
    ghostStrength: row.ghost_strength,
    lastGhostPassAt: row.last_ghost_pass_at,
    aggressionLevel: row.aggression_level,
    lastReportAt: row.last_report_at ?? null,
    aggressionDecayFrom: row.aggression_decay_from ?? null,
    photoPath: row.photo_path ?? null,
    deleted: row.deleted === 1,
  };
}

export function behaviorLogToRow(log: BehaviorLog): BehaviorLogRow {
  return {
    id: log.id,
    option_id: log.optionId,
    latitude: log.latitude,
    longitude: log.longitude,
    accuracy_m: log.accuracyMeters,
    approximate: log.approximate ? 1 : 0,
    created_at: log.createdAt,
    updated_at: log.updatedAt,
    deleted: log.deleted ? 1 : 0,
  };
}

export function rowToBehaviorLog(row: BehaviorLogRow): BehaviorLog {
  return {
    id: row.id,
    optionId: row.option_id,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracyMeters: row.accuracy_m,
    approximate: row.approximate === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted === 1,
  };
}
