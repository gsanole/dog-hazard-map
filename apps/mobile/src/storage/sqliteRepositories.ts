import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  BehaviorLog,
  BehaviorLogRepository,
  LocalSyncStore,
  Pin,
  PinRepository,
  SyncRow,
  SyncTable,
} from '@dog-hazard-map/core';
import {
  behaviorLogToRow,
  pinToRow,
  rowToBehaviorLog,
  rowToPin,
  type BehaviorLogRow,
  type PinRow,
} from './rows';

/** INSERT OR REPLACE for a row object, with named parameters. */
function upsert(db: SQLiteDatabase, table: SyncTable, row: object, dirty: boolean) {
  const full = { ...row, dirty: dirty ? 1 : 0 };
  const columns = Object.keys(full);
  const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${columns
    .map((c) => `$${c}`)
    .join(', ')})`;
  const params = Object.fromEntries(Object.entries(full).map(([k, v]) => [`$${k}`, v]));
  return db.runAsync(sql, params);
}

/**
 * The quick undo. A row the server has never seen is deleted outright.
 * One it already has is marked deleted and left unsent, so the delete syncs too.
 */
async function takeBack(db: SQLiteDatabase, table: SyncTable, id: string, now: number) {
  await db.runAsync(`DELETE FROM ${table} WHERE id = ? AND dirty = 1`, id);
  await db.runAsync(
    `UPDATE ${table} SET deleted = 1, updated_at = ?, dirty = 1 WHERE id = ? AND dirty = 0`,
    now,
    id,
  );
}

export function sqlitePinRepository(db: Promise<SQLiteDatabase>): PinRepository {
  return {
    async save(pin: Pin) {
      await upsert(await db, 'pins', pinToRow(pin), true);
    },
    async erase(id: string, now: number) {
      await takeBack(await db, 'pins', id, now);
    },
    async listActive() {
      const rows = await (await db).getAllAsync<PinRow>(
        "SELECT * FROM pins WHERE deleted = 0 AND state != 'cleared'",
      );
      return rows.map(rowToPin);
    },
  };
}

export function sqliteBehaviorLogRepository(db: Promise<SQLiteDatabase>): BehaviorLogRepository {
  return {
    async save(log: BehaviorLog) {
      await upsert(await db, 'behavior_logs', behaviorLogToRow(log), true);
    },
    async erase(id: string, now: number) {
      await takeBack(await db, 'behavior_logs', id, now);
    },
  };
}

const toRow = (table: SyncTable, r: SyncRow) =>
  table === 'pins' ? pinToRow(r as Pin) : behaviorLogToRow(r as BehaviorLog);
const fromRow = (table: SyncTable, r: PinRow | BehaviorLogRow): SyncRow =>
  table === 'pins' ? rowToPin(r as PinRow) : rowToBehaviorLog(r as BehaviorLogRow);

/** The phone's side of sync, on the same SQLite tables the screens use. */
export function sqliteLocalSyncStore(db: Promise<SQLiteDatabase>): LocalSyncStore {
  return {
    async dirtyRows(table) {
      const rows = await (await db).getAllAsync<PinRow | BehaviorLogRow>(
        `SELECT * FROM ${table} WHERE dirty = 1`,
      );
      return rows.map((r) => fromRow(table, r));
    },
    async markClean(table, sent) {
      const d = await db;
      for (const { id, updatedAt } of sent) {
        await d.runAsync(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ?`, id, updatedAt);
      }
    },
    async getRow(table, id) {
      const row = await (await db).getFirstAsync<PinRow | BehaviorLogRow>(
        `SELECT * FROM ${table} WHERE id = ?`,
        id,
      );
      return row ? fromRow(table, row) : undefined;
    },
    async putFromRemote(table, row) {
      await upsert(await db, table, toRow(table, row), false);
    },
    async getCursor(table) {
      const row = await (await db).getFirstAsync<{ cursor: number }>(
        'SELECT cursor FROM sync_cursors WHERE table_name = ?',
        table,
      );
      return row?.cursor ?? 0;
    },
    async setCursor(table, cursor) {
      await (await db).runAsync(
        'INSERT OR REPLACE INTO sync_cursors (table_name, cursor) VALUES (?, ?)',
        table,
        cursor,
      );
    },
  };
}
