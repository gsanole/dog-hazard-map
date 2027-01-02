import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  BehaviorLog,
  BehaviorLogRepository,
  LocalSyncStore,
  PendingPhoto,
  PendingPhotoDeletion,
  PhotoDeletionQueue,
  PhotoQueue,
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
    async listActive() {
      const rows = await (await db).getAllAsync<BehaviorLogRow>('SELECT * FROM behavior_logs WHERE deleted = 0');
      return rows.map(rowToBehaviorLog);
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

interface PhotoUploadRow {
  pin_id: string;
  local_uri: string;
  attempts: number;
  next_try_at: number;
  rejections: number;
  stuck: number;
  last_error: string | null;
}

/** Photos waiting to upload, kept on the phone so they survive the app closing. */
export function sqlitePhotoQueue(db: Promise<SQLiteDatabase>): PhotoQueue {
  const put = async (p: PendingPhoto) => {
    await (await db).runAsync(
      `INSERT OR REPLACE INTO photo_uploads
        (pin_id, local_uri, attempts, next_try_at, rejections, stuck, last_error)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      p.pinId,
      p.localUri,
      p.attempts,
      p.nextTryAt,
      p.rejections,
      p.stuck ? 1 : 0,
      p.lastError,
    );
  };
  return {
    add: put,
    update: put,
    async list() {
      const rows = await (await db).getAllAsync<PhotoUploadRow>('SELECT * FROM photo_uploads');
      return rows.map((r) => ({
        pinId: r.pin_id,
        localUri: r.local_uri,
        attempts: r.attempts,
        nextTryAt: r.next_try_at,
        rejections: r.rejections,
        stuck: r.stuck === 1,
        lastError: r.last_error,
      }));
    },
    async remove(pinId) {
      await (await db).runAsync('DELETE FROM photo_uploads WHERE pin_id = ?', pinId);
    },
  };
}

/** Photo files waiting to be deleted from storage, kept so deletes survive the app closing. */
export function sqlitePhotoDeletionQueue(db: Promise<SQLiteDatabase>): PhotoDeletionQueue {
  return {
    async add(path) {
      await (await db).runAsync('INSERT OR IGNORE INTO photo_deletions (path, attempts, next_try_at) VALUES (?, 0, 0)', path);
    },
    async list() {
      const rows = await (await db).getAllAsync<{ path: string; attempts: number; next_try_at: number }>(
        'SELECT * FROM photo_deletions',
      );
      return rows.map((r): PendingPhotoDeletion => ({ path: r.path, attempts: r.attempts, nextTryAt: r.next_try_at }));
    },
    async update(item) {
      await (await db).runAsync(
        'UPDATE photo_deletions SET attempts = ?, next_try_at = ? WHERE path = ?',
        item.attempts,
        item.nextTryAt,
        item.path,
      );
    },
    async remove(path) {
      await (await db).runAsync('DELETE FROM photo_deletions WHERE path = ?', path);
    },
  };
}

/** Empties every table of the user's data on this phone (Delete my data). Settings stay. */
export async function wipeLocalData(db: Promise<SQLiteDatabase>): Promise<void> {
  await (await db).execAsync(`
    DELETE FROM pins;
    DELETE FROM behavior_logs;
    DELETE FROM photo_uploads;
    DELETE FROM photo_deletions;
    DELETE FROM sync_cursors;
  `);
}
