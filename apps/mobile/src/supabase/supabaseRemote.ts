import type { RemoteStore, SyncRow, SyncTable } from '@dog-hazard-map/core';
import { fromRemote, toRemote } from './remoteRows';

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
}

/** Refresh a session this close to expiring rather than risk it failing mid-sync. */
const REFRESH_MARGIN_MS = 60_000;
/** Rows asked for per page when pulling. */
const PAGE_SIZE = 1000;

interface Options {
  /** The Project URL, e.g. https://abc.supabase.co */
  url: string;
  /** The publishable key. Never the secret key. */
  publishableKey: string;
  fetch: typeof globalThis.fetch;
  sessions: SessionStore;
  now: () => number;
}

/**
 * Talks to Supabase over its REST API with plain fetch.
 * Signs in anonymously on first use; row-level security keeps each user's rows private.
 */
export function createSupabaseRemote({ url, publishableKey, fetch, sessions, now }: Options): RemoteStore {
  let session: StoredSession | null = null;

  async function call(path: string, init: { method: string; headers?: Record<string, string>; body?: unknown }, token?: string) {
    const headers: Record<string, string> = { apikey: publishableKey, 'Content-Type': 'application/json', ...init.headers };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${url}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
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
  async function rest(path: string, init: { method: string; headers?: Record<string, string>; body?: unknown }) {
    let current = await activeSession();
    let res = await call(path, init, current.accessToken);
    if (res.status === 401) {
      current = await refresh(current);
      res = await call(path, init, current.accessToken);
    }
    if (!res.ok) throw new Error(`Supabase ${init.method} ${path} failed (${res.status}): ${await res.text()}`);
    return res;
  }

  return {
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
