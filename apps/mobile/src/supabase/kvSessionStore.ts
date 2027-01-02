import Storage from 'expo-sqlite/kv-store';
import type { SessionStore, StoredSession } from './supabaseRemote';

const KEY = 'supabase-session';

/** Keeps the Supabase session in the phone's on-device key-value store. */
export const kvSessionStore: SessionStore = {
  async load() {
    const raw = await Storage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  },
  async save(session) {
    await Storage.setItem(KEY, JSON.stringify(session));
  },
  async clear() {
    await Storage.removeItem(KEY);
  },
};
