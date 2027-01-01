import type { Pin } from '../pins/types';
import {
  MAX_SYNC_FAILURES,
  afterSyncAttempt,
  initialSyncStatus,
  mergeDecision,
  retryDelayMs,
  syncOnce,
  type LocalSyncStore,
  type RemoteStore,
  type SyncTable,
} from './sync';

const t0 = 1_767_000_000_000;
const pin = (id: string, updatedAt: number, overrides: Partial<Pin> = {}): Pin => ({
  id,
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 43,
  longitude: -88,
  accuracyMeters: 5,
  approximate: false,
  createdAt: t0,
  updatedAt,
  expiresAt: null,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
  ...overrides,
});

describe('mergeDecision: newest edit wins', () => {
  it('takes a remote row the phone has never seen', () => {
    expect(mergeDecision(undefined, pin('a', t0))).toBe('take-remote');
  });

  it('takes the remote row when it is newer', () => {
    expect(mergeDecision(pin('a', t0), pin('a', t0 + 1))).toBe('take-remote');
  });

  it('keeps the phone row when it is newer', () => {
    expect(mergeDecision(pin('a', t0 + 1), pin('a', t0))).toBe('keep-local');
  });

  it('keeps the phone row on a tie', () => {
    expect(mergeDecision(pin('a', t0), pin('a', t0))).toBe('keep-local');
  });

  it('ignores a deleted row the phone never had', () => {
    expect(mergeDecision(undefined, pin('a', t0, { deleted: true }))).toBe('keep-local');
  });

  it('takes a newer delete, so a cleared pin does not come back', () => {
    expect(mergeDecision(pin('a', t0), pin('a', t0 + 1, { deleted: true }))).toBe('take-remote');
  });
});

/** An in-memory phone store, with the same rules SQLite will follow. */
class FakeLocal implements LocalSyncStore {
  rows: Record<SyncTable, Map<string, { row: Pin; dirty: boolean }>> = {
    pins: new Map(),
    behavior_logs: new Map(),
  };
  cursors: Record<SyncTable, number> = { pins: 0, behavior_logs: 0 };
  async dirtyRows(table: SyncTable) {
    return [...this.rows[table].values()].filter((r) => r.dirty).map((r) => r.row);
  }
  async markClean(table: SyncTable, sent: { id: string; updatedAt: number }[]) {
    for (const s of sent) {
      const r = this.rows[table].get(s.id);
      if (r && r.row.updatedAt === s.updatedAt) r.dirty = false;
    }
  }
  async getRow(table: SyncTable, id: string) {
    return this.rows[table].get(id)?.row;
  }
  async putFromRemote(table: SyncTable, row: Pin) {
    this.rows[table].set(row.id, { row, dirty: false });
  }
  async getCursor(table: SyncTable) {
    return this.cursors[table];
  }
  async setCursor(table: SyncTable, cursor: number) {
    this.cursors[table] = cursor;
  }
}

class FakeRemote implements RemoteStore {
  rows: Record<SyncTable, Map<string, Pin>> = { pins: new Map(), behavior_logs: new Map() };
  pushed: { table: SyncTable; ids: string[] }[] = [];
  failPush = false;
  async push(table: SyncTable, rows: Pin[]) {
    if (this.failPush) throw new Error('offline');
    this.pushed.push({ table, ids: rows.map((r) => r.id) });
    rows.forEach((r) => this.rows[table].set(r.id, r));
  }
  async pullSince(table: SyncTable, cursor: number) {
    return [...this.rows[table].values()]
      .filter((r) => r.updatedAt > cursor)
      .sort((a, b) => a.updatedAt - b.updatedAt);
  }
}

describe('syncOnce', () => {
  it('pushes unsent changes and marks them sent', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    local.rows.pins.set('a', { row: pin('a', t0), dirty: true });

    await syncOnce({ local, remote });

    expect(remote.rows.pins.get('a')).toEqual(pin('a', t0));
    expect(local.rows.pins.get('a')?.dirty).toBe(false);
  });

  it('pushes before it pulls, so an older server copy never overwrites an unsent edit', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    remote.rows.pins.set('a', pin('a', t0, { optionId: 'old' }));
    local.rows.pins.set('a', { row: pin('a', t0 + 5, { optionId: 'new' }), dirty: true });

    await syncOnce({ local, remote });

    expect(local.rows.pins.get('a')?.row.optionId).toBe('new');
    expect(remote.rows.pins.get('a')?.optionId).toBe('new');
  });

  it('pulls rows from the server that the phone does not have', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    remote.rows.behavior_logs.set('b', pin('b', t0));

    await syncOnce({ local, remote });

    expect(local.rows.behavior_logs.get('b')?.row.id).toBe('b');
  });

  it('remembers how far it has pulled, so the next sync asks only for newer rows', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    remote.rows.pins.set('a', pin('a', t0 + 10));
    remote.rows.pins.set('b', pin('b', t0 + 20));

    await syncOnce({ local, remote });

    expect(local.cursors.pins).toBe(t0 + 20);
  });

  it('keeps an edit that was made while its push was in flight marked unsent', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    local.rows.pins.set('a', { row: pin('a', t0), dirty: true });
    const push = remote.push.bind(remote);
    remote.push = async (table, rows) => {
      await push(table, rows);
      local.rows.pins.set('a', { row: pin('a', t0 + 1), dirty: true });
    };

    await syncOnce({ local, remote });

    expect(local.rows.pins.get('a')?.dirty).toBe(true);
  });

  it('sends nothing when there is nothing to send', async () => {
    const remote = new FakeRemote();

    await syncOnce({ local: new FakeLocal(), remote });

    expect(remote.pushed).toEqual([]);
  });

  it('fails without losing anything when the network is down', async () => {
    const local = new FakeLocal();
    const remote = new FakeRemote();
    remote.failPush = true;
    local.rows.pins.set('a', { row: pin('a', t0), dirty: true });

    await expect(syncOnce({ local, remote })).rejects.toThrow('offline');

    expect(local.rows.pins.get('a')).toEqual({ row: pin('a', t0), dirty: true });
  });
});

describe('retries', () => {
  it('waits longer after each failure, up to 5 minutes', () => {
    expect(retryDelayMs(1)).toBe(5_000);
    expect(retryDelayMs(2)).toBe(10_000);
    expect(retryDelayMs(3)).toBe(20_000);
    expect(retryDelayMs(20)).toBe(300_000);
  });

  it('is fine after a success', () => {
    const status = afterSyncAttempt(initialSyncStatus, { ok: true }, t0);
    expect(status).toEqual({ failures: 0, state: 'synced', retryAt: null });
  });

  it('schedules a retry after a failure', () => {
    const status = afterSyncAttempt(initialSyncStatus, { ok: false }, t0);
    expect(status).toEqual({ failures: 1, state: 'retrying', retryAt: t0 + 5_000 });
  });

  it('stops retrying and reports "not synced" after 5 failures in a row', () => {
    expect(MAX_SYNC_FAILURES).toBe(5);
    let status = initialSyncStatus;
    for (let i = 0; i < 5; i++) status = afterSyncAttempt(status, { ok: false }, t0);
    expect(status).toEqual({ failures: 5, state: 'not-synced', retryAt: null });
  });

  it('recovers when a later sync works', () => {
    const stuck = { failures: 5, state: 'not-synced' as const, retryAt: null };
    expect(afterSyncAttempt(stuck, { ok: true }, t0).state).toBe('synced');
  });
});
