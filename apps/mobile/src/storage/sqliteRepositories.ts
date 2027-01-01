import type { SQLiteDatabase } from 'expo-sqlite';
import type { BehaviorLog, BehaviorLogRepository, Pin, PinRepository } from '@dog-hazard-map/core';
import { behaviorLogToRow, pinToRow, rowToPin, type PinRow } from './rows';

/** INSERT OR REPLACE for a row object, with named parameters. */
function upsert(db: SQLiteDatabase, table: string, row: object) {
  const columns = Object.keys(row);
  const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${columns
    .map((c) => `$${c}`)
    .join(', ')})`;
  const params = Object.fromEntries(Object.entries(row).map(([k, v]) => [`$${k}`, v]));
  return db.runAsync(sql, params);
}

export function sqlitePinRepository(db: Promise<SQLiteDatabase>): PinRepository {
  return {
    async save(pin: Pin) {
      await upsert(await db, 'pins', pinToRow(pin));
    },
    async erase(id: string) {
      await (await db).runAsync('DELETE FROM pins WHERE id = ?', id);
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
      await upsert(await db, 'behavior_logs', behaviorLogToRow(log));
    },
    async erase(id: string) {
      await (await db).runAsync('DELETE FROM behavior_logs WHERE id = ?', id);
    },
  };
}
