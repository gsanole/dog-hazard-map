import type { Pin } from '@dog-hazard-map/core';
import { createSupabaseRemote, type StoredSession, type SessionStore } from './supabaseRemote';

const URL = 'https://proj.supabase.co';
const KEY = 'sb_publishable_test';
const t0 = 1_767_000_000_000;

const pin: Pin = {
  id: '6f1c0a52-0000-4000-8000-000000000001',
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 43.01,
  longitude: -87.99,
  accuracyMeters: null,
  approximate: true,
  createdAt: t0,
  updatedAt: t0 + 1,
  expiresAt: t0 + 100,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  deleted: false,
};

const pinRow = {
  id: pin.id,
  user_id: 'user-1',
  category_id: 'hazard',
  option_id: 'glass',
  latitude: 43.01,
  longitude: -87.99,
  accuracy_m: null,
  approximate: true,
  created_at: t0,
  updated_at: t0 + 1,
  expires_at: t0 + 100,
  state: 'live',
  ghost_strength: null,
  last_ghost_pass_at: null,
  aggression_level: null,
  deleted: false,
};

function memorySessionStore(initial: StoredSession | null = null): SessionStore & { value: StoredSession | null } {
  return {
    value: initial,
    async load() {
      return this.value;
    },
    async save(s) {
      this.value = s;
    },
  };
}

function reply(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response);
}

const signupBody = {
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  expires_in: 3600,
  user: { id: 'user-1' },
};

const validSession: StoredSession = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  expiresAt: t0 + 3_600_000,
  userId: 'user-1',
};

function setup({ session = null as StoredSession | null, now = t0 } = {}) {
  const fetch = jest.fn();
  const sessions = memorySessionStore(session);
  const remote = createSupabaseRemote({ url: URL, publishableKey: KEY, fetch, sessions, now: () => now });
  return { fetch, sessions, remote };
}

describe('signing in', () => {
  it('signs in anonymously the first time and keeps the session', async () => {
    const { fetch, sessions, remote } = setup();
    fetch.mockReturnValueOnce(reply(200, signupBody)).mockReturnValueOnce(reply(200, []));

    await remote.pullSince('pins', 0);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/auth/v1/signup`);
    expect(init.method).toBe('POST');
    expect(init.headers.apikey).toBe(KEY);
    expect(JSON.parse(init.body)).toEqual({});
    expect(sessions.value).toEqual({ ...validSession, expiresAt: t0 + 3_600_000 });
  });

  it('reuses a saved session instead of signing in again', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(200, []));

    await remote.pullSince('pins', 0);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer access-1');
  });

  it('refreshes a session that is about to expire', async () => {
    const { fetch, sessions, remote } = setup({
      session: { ...validSession, expiresAt: t0 + 30_000 },
    });
    fetch
      .mockReturnValueOnce(reply(200, { ...signupBody, access_token: 'access-2', refresh_token: 'refresh-2' }))
      .mockReturnValueOnce(reply(200, []));

    await remote.pullSince('pins', 0);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/auth/v1/token?grant_type=refresh_token`);
    expect(JSON.parse(init.body)).toEqual({ refresh_token: 'refresh-1' });
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer access-2');
    expect(sessions.value?.accessToken).toBe('access-2');
  });

  it('refreshes and tries once more when the server says the session expired', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch
      .mockReturnValueOnce(reply(401, { message: 'JWT expired' }))
      .mockReturnValueOnce(reply(200, { ...signupBody, access_token: 'access-2' }))
      .mockReturnValueOnce(reply(200, []));

    await expect(remote.pullSince('pins', 0)).resolves.toEqual([]);
    expect(fetch.mock.calls[2][1].headers.Authorization).toBe('Bearer access-2');
  });

  it('never sends a session to the sign-in endpoint', async () => {
    const { fetch, remote } = setup();
    fetch.mockReturnValueOnce(reply(200, signupBody)).mockReturnValueOnce(reply(200, []));

    await remote.pullSince('pins', 0);

    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
});

describe('pushing', () => {
  it('upserts rows by id, in the server column format', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(201, null));

    await remote.push('pins', [pin]);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/rest/v1/pins?on_conflict=id`);
    expect(init.method).toBe('POST');
    expect(init.headers.Prefer).toBe('resolution=merge-duplicates,return=minimal');
    expect(init.headers.apikey).toBe(KEY);
    const { user_id, ...withoutUser } = pinRow;
    expect(JSON.parse(init.body)).toEqual([withoutUser]);
  });

  it('fails loudly when the server refuses', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(500, { message: 'boom' }));

    await expect(remote.push('pins', [pin])).rejects.toThrow(/500/);
  });

  it('fails when there is no network, so sync can retry', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(remote.push('pins', [pin])).rejects.toThrow(/Network/);
  });
});

describe('pulling', () => {
  it('asks for rows edited after the cursor, oldest first, and converts them', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(200, [pinRow]));

    const rows = await remote.pullSince('pins', t0);

    expect(fetch.mock.calls[0][0]).toBe(
      `${URL}/rest/v1/pins?select=*&updated_at=gt.${t0}&order=updated_at.asc&limit=1000`,
    );
    expect(rows).toEqual([pin]);
  });

  it('converts behavior logs too', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(
      reply(200, [
        {
          id: 'b1',
          user_id: 'user-1',
          option_id: 'reacted',
          latitude: 43,
          longitude: -88,
          accuracy_m: 4,
          approximate: false,
          created_at: 1,
          updated_at: 2,
          deleted: false,
        },
      ]),
    );

    expect(await remote.pullSince('behavior_logs', 0)).toEqual([
      {
        id: 'b1',
        optionId: 'reacted',
        latitude: 43,
        longitude: -88,
        accuracyMeters: 4,
        approximate: false,
        createdAt: 1,
        updatedAt: 2,
        deleted: false,
      },
    ]);
  });

  it('keeps asking until it has every page', async () => {
    const { fetch, remote } = setup({ session: validSession });
    const page = Array.from({ length: 1000 }, (_, i) => ({ ...pinRow, id: `p${i}`, updated_at: i + 1 }));
    fetch.mockReturnValueOnce(reply(200, page)).mockReturnValueOnce(reply(200, [{ ...pinRow, id: 'last', updated_at: 2000 }]));

    const rows = await remote.pullSince('pins', 0);

    expect(rows).toHaveLength(1001);
    expect(fetch.mock.calls[1][0]).toContain('updated_at=gt.1000');
  });
});
