import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as ExpoHaptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { File } from 'expo-file-system';
import { syncOnce, uploadPendingPhotos, type PhotoQueue } from '@dog-hazard-map/core';
import { expoAlerts } from '../alerts/expoAlerts';
import { expoLocationService } from '../location/expoLocationService';
import { expoCamera } from '../photos/expoCamera';
import { kvSettingsStore } from '../settings/kvSettingsStore';
import { kvOnboardingStore } from '../onboarding/kvOnboardingStore';
import { openDatabase } from '../storage/database';
import {
  sqliteBehaviorLogRepository,
  sqliteLocalSyncStore,
  sqlitePhotoQueue,
  sqlitePinRepository,
} from '../storage/sqliteRepositories';
import { kvSessionStore } from '../supabase/kvSessionStore';
import { createSupabaseRemote } from '../supabase/supabaseRemote';
import type { AppServices } from './AppServices';

/** The real services, for the running app. Tests use test-utils instead. */
export function createRealServices(): AppServices {
  const db = openDatabase();
  const now = () => Date.now();
  const pins = sqlitePinRepository(db);
  const photoQueue = sqlitePhotoQueue(db);
  return {
    location: expoLocationService,
    pins,
    behaviorLogs: sqliteBehaviorLogRepository(db),
    haptics: {
      confirm() {
        ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success).catch(() => {});
      },
    },
    now,
    newId: () => Crypto.randomUUID(),
    alerts: expoAlerts,
    settings: kvSettingsStore,
    onboarding: kvOnboardingStore,
    screen: {
      keepAwake(on) {
        const done = on ? activateKeepAwakeAsync('walk') : deactivateKeepAwake('walk');
        done.catch(() => {});
      },
    },
    camera: expoCamera,
    photoQueue,
    sync: createSync(db, now, pins, photoQueue),
  };
}

/** Sync with Supabase, or null if the app has no Supabase settings (see .env.example). */
function createSync(
  db: ReturnType<typeof openDatabase>,
  now: () => number,
  pins: AppServices['pins'],
  photoQueue: PhotoQueue,
): AppServices['sync'] {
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
    readFile: (uri) => new File(uri).arrayBuffer(),
  });
  return {
    async run(options) {
      await syncOnce({ local, remote });
      // Photos go up after their pins. Failures wait for a later sync; they never fail this one.
      const { uploaded, nextRetryAt, stuck } = await uploadPendingPhotos({
        queue: photoQueue,
        local,
        uploader: remote,
        savePin: (pin) => pins.save(pin),
        now: now(),
        retryStuck: options?.retryStuck ?? false,
        // A photo the server keeps refusing is likely a bug, not bad signal: tell us.
        report: (problem) => {
          remote.reportProblem({
            kind: 'photo-stuck',
            detail: `${problem.error} (refused ${problem.rejections} times, pin ${problem.pinId})`,
            appVersion: Constants.expoConfig?.version ?? 'unknown',
          });
        },
      });
      // Send the pins that now say where their photo is.
      if (uploaded > 0) await syncOnce({ local, remote });
      return { wakeAt: nextRetryAt, stuckPhotos: stuck };
    },
  };
}
