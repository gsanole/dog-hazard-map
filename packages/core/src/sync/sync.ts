import type { BehaviorLog, Pin } from '../pins/types';

/** The tables that sync. Names match the Supabase tables. */
export type SyncTable = 'pins' | 'behavior_logs';
export const SYNC_TABLES: readonly SyncTable[] = ['pins', 'behavior_logs'];

/** Anything that syncs has an id, an edit time and a soft-delete flag. */
export type SyncRow = Pin | BehaviorLog;

/** The phone's side of sync. SQLite in the app, in-memory in tests. */
export interface LocalSyncStore {
  /** Rows changed on the phone and not yet confirmed by the server. */
  dirtyRows(table: SyncTable): Promise<SyncRow[]>;
  /** Marks rows sent, but only if they haven't been edited again since. */
  markClean(table: SyncTable, sent: { id: string; updatedAt: number }[]): Promise<void>;
  getRow(table: SyncTable, id: string): Promise<SyncRow | undefined>;
  /** Saves a row that came from the server, as already sent. */
  putFromRemote(table: SyncTable, row: SyncRow): Promise<void>;
  /** The newest server edit time already pulled. */
  getCursor(table: SyncTable): Promise<number>;
  setCursor(table: SyncTable, cursor: number): Promise<void>;
}

/** The server's side of sync. Supabase in the app, in-memory in tests. */
export interface RemoteStore {
  /** Saves rows, replacing any with the same id. */
  push(table: SyncTable, rows: SyncRow[]): Promise<void>;
  /** Rows edited after `cursor`, oldest edit first. */
  pullSince(table: SyncTable, cursor: number): Promise<SyncRow[]>;
}

export type MergeDecision = 'take-remote' | 'keep-local';

/** Newest edit wins. A tie keeps the phone's copy. Deletes for rows never seen are ignored. */
export function mergeDecision(local: SyncRow | undefined, remote: SyncRow): MergeDecision {
  if (!local) return remote.deleted ? 'keep-local' : 'take-remote';
  return remote.updatedAt > local.updatedAt ? 'take-remote' : 'keep-local';
}

/**
 * One full sync: push every unsent change first, then pull what's newer.
 * Pushing first means an older server copy can never overwrite an unsent edit.
 * Throws if the network fails; nothing on the phone is lost when it does.
 */
export async function syncOnce({ local, remote }: { local: LocalSyncStore; remote: RemoteStore }) {
  for (const table of SYNC_TABLES) {
    const dirty = await local.dirtyRows(table);
    if (dirty.length > 0) {
      await remote.push(table, dirty);
      await local.markClean(
        table,
        dirty.map((r) => ({ id: r.id, updatedAt: r.updatedAt })),
      );
    }
  }

  for (const table of SYNC_TABLES) {
    let cursor = await local.getCursor(table);
    const incoming = await remote.pullSince(table, cursor);
    for (const row of incoming) {
      if (mergeDecision(await local.getRow(table, row.id), row) === 'take-remote') {
        await local.putFromRemote(table, row);
      }
      cursor = Math.max(cursor, row.updatedAt);
    }
    await local.setCursor(table, cursor);
  }
}

/** After this many failures in a row, stop retrying and say "not synced". */
export const MAX_SYNC_FAILURES = 5;
const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 5 * 60_000;

/** How long to wait before retrying after `failures` failures in a row. */
export function retryDelayMs(failures: number): number {
  return Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** (failures - 1));
}

export interface SyncStatus {
  failures: number;
  state: 'synced' | 'retrying' | 'not-synced';
  /** When to try again, or null if no retry is scheduled. */
  retryAt: number | null;
}

export const initialSyncStatus: SyncStatus = { failures: 0, state: 'synced', retryAt: null };

export function afterSyncAttempt(status: SyncStatus, result: { ok: boolean }, now: number): SyncStatus {
  if (result.ok) return initialSyncStatus;
  const failures = status.failures + 1;
  if (failures >= MAX_SYNC_FAILURES) return { failures, state: 'not-synced', retryAt: null };
  return { failures, state: 'retrying', retryAt: now + retryDelayMs(failures) };
}
