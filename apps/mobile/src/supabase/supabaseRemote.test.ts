import type { Pin } from '@dog-hazard-map/core';
import { PhotoUploadError } from '@dog-hazard-map/core';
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
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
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
  last_report_at: null,
  aggression_decay_from: null,
  photo_path: null,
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
    async clear() {
      this.value = null;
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

const PHOTO_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer;

function setup({ session = null as StoredSession | null, now = t0 } = {}) {
  const fetch = jest.fn();
  const sessions = memorySessionStore(session);
  const readFile = jest.fn(async (_uri: string) => PHOTO_BYTES);
  const remote = createSupabaseRemote({ url: URL, publishableKey: KEY, fetch, sessions, now: () => now, readFile });
  return { fetch, sessions, remote, readFile };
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

describe('photos', () => {
  it('knows who the signed-in user is, signing in first if needed', async () => {
    const { fetch, remote } = setup();
    fetch.mockReturnValueOnce(reply(200, signupBody));

    await expect(remote.userId()).resolves.toBe('user-1');
    await expect(remote.userId()).resolves.toBe('user-1');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('uploads a photo file to the private photo bucket', async () => {
    const { fetch, remote, readFile } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(200, { Key: 'pin-photos/user-1/p1.jpg' }));

    await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/storage/v1/object/pin-photos/user-1/p1.jpg`);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    expect(init.headers.apikey).toBe(KEY);
    // A retry after a half-finished upload replaces the file instead of failing.
    expect(init.headers['x-upsert']).toBe('true');
    expect(init.headers['Content-Type']).toBe('image/jpeg');
    // The photo's bytes go up as-is, read from the file on the phone.
    expect(readFile).toHaveBeenCalledWith('file:///cache/p1.jpg');
    expect(init.body).toBe(PHOTO_BYTES);
  });

  it('sends the bytes again when it retries after an expired session', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch
      .mockReturnValueOnce(reply(401, { message: 'JWT expired' }))
      .mockReturnValueOnce(reply(200, { ...signupBody, access_token: 'access-2' }))
      .mockReturnValueOnce(reply(200, {}));

    await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg');

    expect(fetch.mock.calls[2][1].body).toBe(PHOTO_BYTES);
  });

  it('calls a server outage a network problem, so it keeps retrying', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(503, { message: 'unavailable' }));

    const error = await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg').catch((e) => e);
    expect(error).toBeInstanceOf(PhotoUploadError);
    expect(error.kind).toBe('network');
    expect(error.message).toMatch(/503/);
  });

  it('calls no signal a network problem', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockRejectedValueOnce(new TypeError('Network request failed'));

    const error = await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg').catch((e) => e);
    expect(error.kind).toBe('network');
  });

  it('calls a refusal (like a bad format) a rejection, with the server’s reason', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(400, { message: 'unsupported format' }));

    const error = await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg').catch((e) => e);
    expect(error.kind).toBe('rejected');
    expect(error.message).toMatch(/400.*unsupported format/);
  });

  it('calls a file it cannot read a rejection too', async () => {
    const { remote, readFile } = setup({ session: validSession });
    readFile.mockRejectedValueOnce(new Error('file not found'));

    const error = await remote.upload('user-1/p1.jpg', 'file:///cache/gone.jpg').catch((e) => e);
    expect(error.kind).toBe('rejected');
    expect(error.message).toMatch(/file not found/);
  });

  it('refreshes once if the session expired mid-upload', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch
      .mockReturnValueOnce(reply(401, { message: 'JWT expired' }))
      .mockReturnValueOnce(reply(200, { ...signupBody, access_token: 'access-2' }))
      .mockReturnValueOnce(reply(200, {}));

    await remote.upload('user-1/p1.jpg', 'file:///cache/p1.jpg');

    expect(fetch.mock.calls[2][1].headers.Authorization).toBe('Bearer access-2');
  });
});

describe('reporting problems', () => {
  it('sends a problem report to the server so a real bug shows up fast', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(201, null));

    await remote.reportProblem({ kind: 'photo-stuck', detail: '400: unsupported format', appVersion: '1.0.0' });

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/rest/v1/client_problems`);
    expect(init.method).toBe('POST');
    expect(init.headers.Prefer).toBe('return=minimal');
    expect(JSON.parse(init.body)).toEqual({ kind: 'photo-stuck', detail: '400: unsupported format', app_version: '1.0.0' });
  });

  it('never throws: a report that fails to send is dropped quietly', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(remote.reportProblem({ kind: 'photo-stuck', detail: 'x', appVersion: '1.0.0' })).resolves.toBeUndefined();
  });
});

describe('showing a photo', () => {
  it('gives the private photo address with the sign-in it needs', async () => {
    const { remote } = setup({ session: validSession });

    await expect(remote.photoSource('user-1/p1.jpg')).resolves.toEqual({
      uri: `${URL}/storage/v1/object/authenticated/pin-photos/user-1/p1.jpg`,
      headers: { Authorization: 'Bearer access-1', apikey: KEY },
    });
  });
});

describe('deleting a photo', () => {
  it('deletes the file from the photo bucket', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(200, { message: 'Successfully deleted' }));

    await remote.remove('user-1/p1.jpg');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/storage/v1/object/pin-photos/user-1/p1.jpg`);
    expect(init.method).toBe('DELETE');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    // Storage refuses "JSON" with an empty body, so a delete must not claim to be JSON.
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.body).toBeUndefined();
  });

  it('counts a photo that is already gone as deleted', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }));

    await expect(remote.remove('user-1/p1.jpg')).resolves.toBeUndefined();
  });

  it('throws on other failures, so the delete is retried', async () => {
    const { fetch, remote } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(503, { message: 'unavailable' }));

    await expect(remote.remove('user-1/p1.jpg')).rejects.toThrow(/503/);
  });
});

describe('deleting all my data', () => {
  it('asks the server to delete this account and its photos', async () => {
    const { fetch, remote, sessions } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(200, { deleted: true, photos: 2 }));

    await remote.deleteMyData();

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${URL}/functions/v1/delete-my-data`);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    expect(init.headers.apikey).toBe(KEY);
    // The account is gone, so the phone forgets its sign-in too.
    expect(sessions.value).toBeNull();
  });

  it('has nothing to delete on the server if this phone never signed in', async () => {
    const { fetch, remote } = setup();

    await remote.deleteMyData();

    expect(fetch).not.toHaveBeenCalled();
  });

  it('fails loudly, keeping the sign-in, if the server could not delete', async () => {
    const { fetch, remote, sessions } = setup({ session: validSession });
    fetch.mockReturnValueOnce(reply(500, 'Delete failed'));

    await expect(remote.deleteMyData()).rejects.toThrow(/500/);
    expect(sessions.value).not.toBeNull();
  });
});
