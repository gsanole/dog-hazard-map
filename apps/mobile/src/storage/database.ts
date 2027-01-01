import * as SQLite from 'expo-sqlite';

/**
 * Each entry upgrades the database by one version. Never edit a shipped
 * migration; add a new one at the end instead.
 */
const MIGRATIONS: string[] = [
  // 1: pins and behavior logs
  `
  CREATE TABLE IF NOT EXISTS pins (
    id TEXT PRIMARY KEY NOT NULL,
    category_id TEXT NOT NULL,
    option_id TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy_m REAL,
    approximate INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER,
    state TEXT NOT NULL,
    ghost_strength INTEGER,
    last_ghost_pass_at INTEGER,
    aggression_level REAL,
    deleted INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS behavior_logs (
    id TEXT PRIMARY KEY NOT NULL,
    option_id TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy_m REAL,
    approximate INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0
  );
  `,
  // 2: sync bookkeeping. dirty = changed on the phone and not yet confirmed by the server.
  `
  ALTER TABLE pins ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE behavior_logs ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  CREATE TABLE IF NOT EXISTS sync_cursors (
    table_name TEXT PRIMARY KEY NOT NULL,
    cursor INTEGER NOT NULL
  );
  `,
  // 3: photos. photo_path = where the pin's photo is in storage once uploaded.
  // photo_uploads = photos taken on the phone that are still waiting to go up.
  `
  ALTER TABLE pins ADD COLUMN photo_path TEXT;
  CREATE TABLE IF NOT EXISTS photo_uploads (
    pin_id TEXT PRIMARY KEY NOT NULL,
    local_uri TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_try_at INTEGER NOT NULL DEFAULT 0
  );
  `,
  // 4: photo uploads the server keeps refusing get marked stuck instead of retrying fast forever.
  `
  ALTER TABLE photo_uploads ADD COLUMN rejections INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE photo_uploads ADD COLUMN stuck INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE photo_uploads ADD COLUMN last_error TEXT;
  `,
  // 5: aggression reports. last_report_at = the last counted report (one per day);
  // aggression_decay_from = where the 0.5-per-2-weeks decay counts from.
  `
  ALTER TABLE pins ADD COLUMN last_report_at INTEGER;
  ALTER TABLE pins ADD COLUMN aggression_decay_from INTEGER;
  `,
  // 6: photo files to delete from storage (their pin was erased or cleared, or the photo removed).
  `
  CREATE TABLE IF NOT EXISTS photo_deletions (
    path TEXT PRIMARY KEY NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_try_at INTEGER NOT NULL DEFAULT 0
  );
  `,
];

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the app's database once and brings it up to the latest version. */
export function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  opening ??= (async () => {
    const db = await SQLite.openDatabaseAsync('dog-hazard-map.db');
    await db.execAsync('PRAGMA journal_mode = WAL;');
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const current = row?.user_version ?? 0;
    for (let version = current; version < MIGRATIONS.length; version++) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(MIGRATIONS[version]);
        await db.execAsync(`PRAGMA user_version = ${version + 1}`);
      });
    }
    return db;
  })();
  return opening;
}
