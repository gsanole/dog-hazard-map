import * as Crypto from 'expo-crypto';
import * as ExpoHaptics from 'expo-haptics';
import { syncOnce } from '@dog-hazard-map/core';
import { expoLocationService } from '../location/expoLocationService';
import { openDatabase } from '../storage/database';
import {
  sqliteBehaviorLogRepository,
  sqliteLocalSyncStore,
  sqlitePinRepository,
} from '../storage/sqliteRepositories';
import { kvSessionStore } from '../supabase/kvSessionStore';
import { createSupabaseRemote } from '../supabase/supabaseRemote';
import type { AppServices } from './AppServices';

/** The real services, for the running app. Tests use test-utils instead. */
export function createRealServices(): AppServices {
  const db = openDatabase();
  const now = () => Date.now();
  return {
    location: expoLocationService,
    pins: sqlitePinRepository(db),
    behaviorLogs: sqliteBehaviorLogRepository(db),
    haptics: {
      confirm() {
        ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success).catch(() => {});
      },
    },
    now,
    newId: () => Crypto.randomUUID(),
    sync: createSync(db, now),
  };
}

/** Sync with Supabase, or null if the app has no Supabase settings (see .env.example). */
function createSync(db: ReturnType<typeof openDatabase>, now: () => number): AppServices['sync'] {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;

  const local = sqliteLocalSyncStore(db);
  const remote = createSupabaseRemote({
    url,
    publishableKey,
    fetch: (...args) => fetch(...args),
    sessions: kvSessionStore,
    now,
  });
  return { run: () => syncOnce({ local, remote }) };
}
