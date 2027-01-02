import { PhotoUploadError, type PhotoUploader, type RemoteStore, type SyncRow, type SyncTable } from '@dog-hazard-map/core';
import { fromRemote, toRemote } from './remoteRows';

/** The server answered, but not with success. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** A problem worth knowing about, sent to the client_problems table. */
export interface ProblemReport {
  kind: string;
  detail: string;
  appVersion: string;
}

/** Statuses that mean "try again later" rather than "no". */
const TEMPORARY_STATUSES = new Set([408, 425, 429]);

/** A signed-in session, kept on the phone between launches. */
export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** When the access token stops working, in ms since the epoch. */
  expiresAt: number;
  userId: string;
}

export interface SessionStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  /** Forgets the sign-in (after the account is deleted). */
  clear(): Promise<void>;
}

/** Refresh a session this close to expiring rather than risk it failing mid-sync. */
const REFRESH_MARGIN_MS = 60_000;
/** Rows asked for per page when pulling. */
const PAGE_SIZE = 1000;
/** The private Storage bucket for pin photos. Each user can only reach their own folder. */
export const PHOTO_BUCKET = 'pin-photos';

interface Options {
  /** The Project URL, e.g. https://abc.supabase.co */
  url: string;
  /** The publishable key. Never the secret key. */
  publishableKey: string;
  fetch: typeof globalThis.fetch;
  sessions: SessionStore;
  now: () => number;
  /** Reads a photo file on the phone into bytes. */
  readFile: (uri: string) => Promise<ArrayBuffer>;
}

/**
 * Talks to Supabase over its REST API with plain fetch.
 * Signs in anonymously on first use; row-level security keeps each user's rows private.
 */
export function createSupabaseRemote({
  url,
  publishableKey,
  fetch,
  sessions,
  now,
  readFile,
}: Options): RemoteStore &
  PhotoUploader & {
    reportProblem(problem: ProblemReport): Promise<void>;
    photoSource(path: string): Promise<{ uri: string; headers: Record<string, string> }>;
    remove(path: string): Promise<void>;
    deleteMyData(): Promise<void>;
  } {
  let session: StoredSession | null = null;

  type Init = { method: string; headers?: Record<string, string>; body?: unknown };

  /** Bytes (a photo) are sent as-is with the caller's Content-Type; anything else is sent as JSON. */
  async function call(path: string, init: Init, token?: string) {
    const isBytes = init.body instanceof ArrayBuffer;
    // Only a JSON body is labelled JSON: Storage refuses the label on an empty body (a delete).
    const isJson = !isBytes && init.body !== undefined;
    const headers: Record<string, string> = {
      apikey: publishableKey,
      ...(isJson ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (isBytes) body = init.body as ArrayBuffer;
    else if (init.body !== undefined) body = JSON.stringify(init.body);
    return fetch(`${url}${path}`, { method: init.method, headers, body });
  }

  async function authRequest(path: string, body: unknown): Promise<StoredSession> {
    const res = await call(path, { method: 'POST', body });
    if (!res.ok) throw new Error(`Supabase sign-in failed (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      user: { id: string };
    };
    const next: StoredSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: now() + data.expires_in * 1000,
      userId: data.user.id,
    };
    session = next;
    await sessions.save(next);
    return next;
  }

  const signUpAnonymously = () => authRequest('/auth/v1/signup', {});
  const refresh = (s: StoredSession) =>
    authRequest('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refreshToken });

  async function activeSession(): Promise<StoredSession> {
    session ??= await sessions.load();
    if (!session) return signUpAnonymously();
    if (session.expiresAt - now() < REFRESH_MARGIN_MS) return refresh(session);
    return session;
  }

  /** A signed-in REST call; on 401 it refreshes once and tries again. */
  async function rest(path: string, init: Init) {
    let current = await activeSession();
    let res = await call(path, init, current.accessToken);
    if (res.status === 401) {
      current = await refresh(current);
      res = await call(path, init, current.accessToken);
    }
    if (!res.ok) throw new HttpError(res.status, `Supabase ${init.method} ${path} failed (${res.status}): ${await res.text()}`);
    return res;
  }

  return {
    async userId() {
      return (await activeSession()).userId;
    },

    async upload(path: string, localUri: string) {
      let bytes: ArrayBuffer;
      try {
        bytes = await readFile(localUri);
      } catch (e) {
        // The file itself is the problem; retrying quickly won't help.
        throw new PhotoUploadError('rejected', `Couldn't read the photo: ${String(e)}`);
      }
      try {
        await rest(`/storage/v1/object/${PHOTO_BUCKET}/${path}`, {
          method: 'POST',
          // x-upsert: a retry after a half-finished upload replaces the file instead of failing.
          headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
          body: bytes,
        });
      } catch (e) {
        const refused = e instanceof HttpError && e.status < 500 && !TEMPORARY_STATUSES.has(e.status);
        throw new PhotoUploadError(refused ? 'rejected' : 'network', String(e instanceof Error ? e.message : e));
      }
    },

    /**
     * Deletes this account on the server: its photos, then the account, which
     * takes its pins, dog log and reports with it. Then the phone forgets the
     * sign-in; the next sync starts a fresh anonymous account.
     */
    async deleteMyData() {
      const saved = session ?? (await sessions.load());
      if (!saved) return; // never signed in: nothing on the server
      await rest('/functions/v1/delete-my-data', { method: 'POST', body: {} });
      session = null;
      await sessions.clear();
    },

    /** Deletes a photo file. One that's already gone counts as deleted. */
    async remove(path: string) {
      try {
        await rest(`/storage/v1/object/${PHOTO_BUCKET}/${path}`, { method: 'DELETE' });
      } catch (e) {
        // Storage answers a missing file with 400 (or 404) and "not_found" / "Object not found".
        const gone = e instanceof HttpError && (e.status === 404 || (e.status === 400 && /not.?found/i.test(e.message)));
        if (!gone) throw e;
      }
    },

    /** Where to load a private photo from, with the sign-in the bucket needs. */
    async photoSource(path: string) {
      const session = await activeSession();
      return {
        uri: `${url}/storage/v1/object/authenticated/${PHOTO_BUCKET}/${path}`,
        headers: { Authorization: `Bearer ${session.accessToken}`, apikey: publishableKey },
      };
    },

    async reportProblem(problem: ProblemReport) {
      try {
        await rest('/rest/v1/client_problems', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: { kind: problem.kind, detail: problem.detail, app_version: problem.appVersion },
        });
      } catch {
        // A report is a nice-to-have; it must never break anything.
      }
    },

    async push(table: SyncTable, rows: SyncRow[]) {
      await rest(`/rest/v1/${table}?on_conflict=id`, {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: rows.map((r) => toRemote(table, r)),
      });
    },

    async pullSince(table: SyncTable, cursor: number) {
      const all: SyncRow[] = [];
      let after = cursor;
      for (;;) {
        const res = await rest(
          `/rest/v1/${table}?select=*&updated_at=gt.${after}&order=updated_at.asc&limit=${PAGE_SIZE}`,
          { method: 'GET' },
        );
        const page = ((await res.json()) as Record<string, unknown>[]).map((r) => fromRemote(table, r));
        all.push(...page);
        if (page.length < PAGE_SIZE) return all;
        after = page[page.length - 1].updatedAt;
      }
    },
  };
}
