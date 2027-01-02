/**
 * Proof that row-level security keeps each user's data to themselves.
 *
 * Signs in two throwaway anonymous users, A and B, with the same public key the
 * app uses. A saves a pin, a dog log entry, a photo and a problem report; B then
 * tries to read, change, overwrite and delete each one, and every attempt must
 * fail. At the end both users delete themselves with "Delete my data".
 *
 * Needs EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
 * read from apps/mobile/.env. Never uses the secret key.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function readEnv(): { url: string; key: string } {
  const vars: Record<string, string> = {};
  try {
    const text = readFileSync(join(__dirname, '../../apps/mobile/.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {
    // Fall back to the real environment below.
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? vars.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? vars.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env');
  return { url: url.replace(/\/$/, ''), key };
}

const { url: URL, key: KEY } = readEnv();
const BUCKET = 'pin-photos';

interface User {
  id: string;
  token: string | null; // null = not signed in at all, just the public key
}

interface Reply {
  status: number;
  ok: boolean;
  body: unknown;
}

async function call(
  user: User,
  path: string,
  init: { method?: string; json?: unknown; bytes?: Uint8Array; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { apikey: KEY, ...init.headers };
  if (user.token) headers.Authorization = `Bearer ${user.token}`;
  let body: BodyInit | undefined;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  } else if (init.bytes) {
    headers['Content-Type'] = 'image/jpeg';
    body = Buffer.from(init.bytes);
  }
  const res = await fetch(`${URL}${path}`, { method: init.method ?? 'GET', headers, body });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON (e.g. photo bytes); keep the text.
  }
  return { status: res.status, ok: res.ok, body: parsed };
}

async function signInAnonymously(): Promise<User> {
  const res = await fetch(`${URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const body = (await res.json()) as { access_token?: string; user?: { id: string }; msg?: string };
  if (!res.ok || !body.access_token || !body.user) {
    throw new Error(`Anonymous sign-in failed (${res.status}): ${JSON.stringify(body)}`);
  }
  return { id: body.user.id, token: body.access_token };
}

const RETURN_ROWS = { Prefer: 'return=representation' };
const UPSERT = { Prefer: 'resolution=merge-duplicates,return=representation' };

let a: User;
let b: User;
const stranger: User = { id: 'none', token: null };
const now = Date.now();
const pinId = randomUUID();
const logId = randomUUID();
let photoPath: string;
const photoBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);

const pinRow = () => ({
  id: pinId,
  category_id: 'hazard',
  option_id: 'glass',
  latitude: 40.44,
  longitude: -79.99,
  accuracy_m: 5,
  approximate: false,
  created_at: now,
  updated_at: now,
  expires_at: null,
  state: 'live',
  ghost_strength: null,
  last_ghost_pass_at: null,
  aggression_level: null,
  deleted: false,
});

const logRow = () => ({
  id: logId,
  option_id: 'sniffed',
  latitude: 40.44,
  longitude: -79.99,
  accuracy_m: 5,
  approximate: false,
  created_at: now,
  updated_at: now,
  deleted: false,
});

/** A's own view of its pin, to check nothing B did got through. */
async function aPin() {
  const r = await call(a, `/rest/v1/pins?id=eq.${pinId}&select=option_id,deleted,user_id`);
  expect(r.status).toBe(200);
  return r.body as { option_id: string; deleted: boolean; user_id: string }[];
}

async function aLog() {
  const r = await call(a, `/rest/v1/behavior_logs?id=eq.${logId}&select=option_id,deleted,user_id`);
  expect(r.status).toBe(200);
  return r.body as { option_id: string; deleted: boolean; user_id: string }[];
}

beforeAll(async () => {
  a = await signInAnonymously();
  b = await signInAnonymously();
  expect(a.id).not.toBe(b.id);
  photoPath = `${a.id}/${pinId}.jpg`;

  // A's data, saved the way the app saves it.
  const pin = await call(a, '/rest/v1/pins', { method: 'POST', json: pinRow(), headers: RETURN_ROWS });
  expect(pin.status).toBe(201);
  const log = await call(a, '/rest/v1/behavior_logs', { method: 'POST', json: logRow(), headers: RETURN_ROWS });
  expect(log.status).toBe(201);
  const photo = await call(a, `/storage/v1/object/${BUCKET}/${photoPath}`, { method: 'POST', bytes: photoBytes });
  expect(photo.ok).toBe(true);
  const problem = await call(a, '/rest/v1/client_problems', {
    method: 'POST',
    json: { kind: 'rls-proof', detail: 'test report from user A' },
  });
  expect(problem.status).toBe(201);
});

afterAll(async () => {
  // "Delete my data" for both test users: removes their photos, then the
  // accounts, which takes their rows with them.
  for (const user of [a, b]) {
    if (user?.token) await call(user, '/functions/v1/delete-my-data', { method: 'POST', json: {} });
  }
});

describe('Pins', () => {
  it('A can see its own pin', async () => {
    const rows = await aPin();
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe(a.id);
  });

  it("B can't see A's pin, even asking for it by id", async () => {
    const byId = await call(b, `/rest/v1/pins?id=eq.${pinId}`);
    expect(byId.status).toBe(200);
    expect(byId.body).toEqual([]);
    const byOwner = await call(b, `/rest/v1/pins?user_id=eq.${a.id}`);
    expect(byOwner.body).toEqual([]);
  });

  it("someone who isn't signed in sees no pins at all", async () => {
    const r = await call(stranger, '/rest/v1/pins?select=id&limit=1');
    expect(r.ok ? r.body : []).toEqual([]);
  });

  it("B can't change A's pin", async () => {
    const r = await call(b, `/rest/v1/pins?id=eq.${pinId}`, {
      method: 'PATCH',
      json: { option_id: 'changed-by-b', updated_at: now + 1 },
      headers: RETURN_ROWS,
    });
    expect(r.body).toEqual([]); // nothing matched
    expect((await aPin())[0].option_id).toBe('glass');
  });

  it("B can't overwrite A's pin by syncing one with the same id", async () => {
    const r = await call(b, '/rest/v1/pins', {
      method: 'POST',
      json: { ...pinRow(), option_id: 'overwritten-by-b', updated_at: now + 2 },
      headers: UPSERT,
    });
    expect(r.ok).toBe(false);
    const rows = await aPin();
    expect(rows[0].option_id).toBe('glass');
    expect(rows[0].user_id).toBe(a.id);
  });

  it("B can't save a pin in A's name", async () => {
    const r = await call(b, '/rest/v1/pins', {
      method: 'POST',
      json: { ...pinRow(), id: randomUUID(), user_id: a.id },
      headers: RETURN_ROWS,
    });
    expect(r.ok).toBe(false);
  });

  it("B can't take A's pin for itself", async () => {
    const r = await call(b, `/rest/v1/pins?id=eq.${pinId}`, {
      method: 'PATCH',
      json: { user_id: b.id },
      headers: RETURN_ROWS,
    });
    expect(r.ok ? r.body : []).toEqual([]);
    expect((await aPin())[0].user_id).toBe(a.id);
  });

  it("B can't delete A's pin", async () => {
    const r = await call(b, `/rest/v1/pins?id=eq.${pinId}`, { method: 'DELETE', headers: RETURN_ROWS });
    expect(r.body).toEqual([]);
    expect(await aPin()).toHaveLength(1);
  });
});

describe('Dog log', () => {
  it('A can see its own entry', async () => {
    expect(await aLog()).toHaveLength(1);
  });

  it("B can't see A's entry", async () => {
    const r = await call(b, `/rest/v1/behavior_logs?id=eq.${logId}`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual([]);
  });

  it("someone who isn't signed in sees no entries", async () => {
    const r = await call(stranger, '/rest/v1/behavior_logs?select=id&limit=1');
    expect(r.ok ? r.body : []).toEqual([]);
  });

  it("B can't change, overwrite or delete A's entry", async () => {
    const patch = await call(b, `/rest/v1/behavior_logs?id=eq.${logId}`, {
      method: 'PATCH',
      json: { option_id: 'changed-by-b' },
      headers: RETURN_ROWS,
    });
    expect(patch.body).toEqual([]);
    const upsert = await call(b, '/rest/v1/behavior_logs', {
      method: 'POST',
      json: { ...logRow(), option_id: 'overwritten-by-b' },
      headers: UPSERT,
    });
    expect(upsert.ok).toBe(false);
    const del = await call(b, `/rest/v1/behavior_logs?id=eq.${logId}`, { method: 'DELETE', headers: RETURN_ROWS });
    expect(del.body).toEqual([]);
    const rows = await aLog();
    expect(rows).toHaveLength(1);
    expect(rows[0].option_id).toBe('sniffed');
    expect(rows[0].deleted).toBe(false);
  });

  it("B can't add an entry to A's log", async () => {
    const r = await call(b, '/rest/v1/behavior_logs', {
      method: 'POST',
      json: { ...logRow(), id: randomUUID(), user_id: a.id },
    });
    expect(r.ok).toBe(false);
  });
});

describe('Photos', () => {
  it('A can download its own photo', async () => {
    const r = await call(a, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(r.status).toBe(200);
  });

  it("B can't download A's photo", async () => {
    const r = await call(b, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(r.ok).toBe(false);
  });

  it("someone who isn't signed in can't download it either, even by its public address", async () => {
    const authed = await call(stranger, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(authed.ok).toBe(false);
    const pub = await call(stranger, `/storage/v1/object/public/${BUCKET}/${photoPath}`);
    expect(pub.ok).toBe(false);
  });

  it("B can't list what's in A's folder", async () => {
    const r = await call(b, `/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      json: { prefix: `${a.id}/`, limit: 100 },
    });
    expect(r.ok ? r.body : []).toEqual([]);
  });

  it("B can't replace A's photo or put a new file in A's folder", async () => {
    const replace = await call(b, `/storage/v1/object/${BUCKET}/${photoPath}`, {
      method: 'PUT',
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    });
    expect(replace.ok).toBe(false);
    const add = await call(b, `/storage/v1/object/${BUCKET}/${a.id}/${randomUUID()}.jpg`, {
      method: 'POST',
      bytes: photoBytes,
    });
    expect(add.ok).toBe(false);
    const still = await call(a, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(still.status).toBe(200);
  });

  it("B can't delete A's photo", async () => {
    await call(b, `/storage/v1/object/${BUCKET}/${photoPath}`, { method: 'DELETE' });
    await call(b, `/storage/v1/object/${BUCKET}`, { method: 'DELETE', json: { prefixes: [photoPath] } });
    const still = await call(a, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(still.status).toBe(200);
  });
});

describe('Problem reports', () => {
  it('nobody can read reports back from the app, not even the one who sent it', async () => {
    const mine = await call(a, '/rest/v1/client_problems?select=id');
    expect(mine.ok ? mine.body : []).toEqual([]);
    const theirs = await call(b, `/rest/v1/client_problems?user_id=eq.${a.id}`);
    expect(theirs.ok ? theirs.body : []).toEqual([]);
  });

  it("B can't send a report in A's name", async () => {
    const r = await call(b, '/rest/v1/client_problems', {
      method: 'POST',
      json: { kind: 'rls-proof', detail: 'pretending to be A', user_id: a.id },
    });
    expect(r.ok).toBe(false);
  });
});

describe('Delete my data', () => {
  it("B can't delete A's account: it only ever deletes the caller", async () => {
    // B calls it... and it deletes B, not A. A's pin is still there afterwards.
    const r = await call(b, '/functions/v1/delete-my-data', { method: 'POST', json: {} });
    expect(r.ok).toBe(true);
    b = { ...b, token: null }; // B is gone; don't delete again in afterAll
    expect(await aPin()).toHaveLength(1);
    const photo = await call(a, `/storage/v1/object/authenticated/${BUCKET}/${photoPath}`);
    expect(photo.status).toBe(200);
  });
});
