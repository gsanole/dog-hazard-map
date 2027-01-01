import type { BehaviorLog, Pin, SyncRow, SyncTable } from '@dog-hazard-map/core';

/** A row as Supabase stores it: snake_case columns, real booleans. */
type RemoteRow = Record<string, unknown>;

/** What gets sent. No user_id: the server fills it in from the session. */
export function toRemote(table: SyncTable, row: SyncRow): RemoteRow {
  if (table === 'pins') {
    const p = row as Pin;
    return {
      id: p.id,
      category_id: p.categoryId,
      option_id: p.optionId,
      latitude: p.latitude,
      longitude: p.longitude,
      accuracy_m: p.accuracyMeters,
      approximate: p.approximate,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
      expires_at: p.expiresAt,
      state: p.state,
      ghost_strength: p.ghostStrength,
      last_ghost_pass_at: p.lastGhostPassAt,
      aggression_level: p.aggressionLevel,
      last_report_at: p.lastReportAt,
      aggression_decay_from: p.aggressionDecayFrom,
      photo_path: p.photoPath,
      deleted: p.deleted,
    };
  }
  const b = row as BehaviorLog;
  return {
    id: b.id,
    option_id: b.optionId,
    latitude: b.latitude,
    longitude: b.longitude,
    accuracy_m: b.accuracyMeters,
    approximate: b.approximate,
    created_at: b.createdAt,
    updated_at: b.updatedAt,
    deleted: b.deleted,
  };
}

/** Postgres bigint can arrive as a string; times are always numbers on the phone. */
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function fromRemote(table: SyncTable, r: RemoteRow): SyncRow {
  if (table === 'pins') {
    const pin: Pin = {
      id: String(r.id),
      categoryId: r.category_id as Pin['categoryId'],
      optionId: String(r.option_id),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      accuracyMeters: num(r.accuracy_m),
      approximate: Boolean(r.approximate),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      expiresAt: num(r.expires_at),
      state: r.state as Pin['state'],
      ghostStrength: num(r.ghost_strength),
      lastGhostPassAt: num(r.last_ghost_pass_at),
      aggressionLevel: num(r.aggression_level),
      lastReportAt: num(r.last_report_at),
      aggressionDecayFrom: num(r.aggression_decay_from),
      photoPath: r.photo_path == null ? null : String(r.photo_path),
      deleted: Boolean(r.deleted),
    };
    return pin;
  }
  const log: BehaviorLog = {
    id: String(r.id),
    optionId: String(r.option_id),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    accuracyMeters: num(r.accuracy_m),
    approximate: Boolean(r.approximate),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    deleted: Boolean(r.deleted),
  };
  return log;
}
