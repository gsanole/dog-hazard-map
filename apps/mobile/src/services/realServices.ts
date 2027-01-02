import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as ExpoHaptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { File } from 'expo-file-system';
import { deletePendingPhotos, syncOnce, uploadPendingPhotos, type PhotoDeletionQueue, type PhotoQueue } from '@dog-hazard-map/core';
import { expoAlerts } from '../alerts/expoAlerts';
import { expoLocationService } from '../location/expoLocationService';
import { expoCamera } from '../photos/expoCamera';
import { kvSettingsStore } from '../settings/kvSettingsStore';
import { kvOnboardingStore } from '../onboarding/kvOnboardingStore';
import { openDatabase } from '../storage/database';
import {
  sqliteBehaviorLogRepository,
  sqliteLocalSyncStore,
  sqlitePhotoDeletionQueue,
  sqlitePhotoQueue,
  sqlitePinRepository,
  wipeLocalData,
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
  const photoDeletions = sqlitePhotoDeletionQueue(db);
  const remote = createRemote(now);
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
    photoDeletions,
    account: {
      // Server first: if that fails, nothing is deleted anywhere and it can be tried again.
      async deleteAllData() {
        if (remote) await remote.deleteMyData();
        await wipeLocalData(db);
      },
    },
    async photoSource(pin) {
      // A photo not uploaded yet is still on the phone.
      const waiting = (await photoQueue.list()).find((p) => p.pinId === pin.id);
      if (waiting) return { uri: waiting.localUri };
      if (pin.photoPath && remote) {
        try {
          return await remote.photoSource(pin.photoPath);
        } catch {
          return null;
        }
      }
      return null;
    },
    sync: remote ? createSync(db, now, pins, photoQueue, photoDeletions, remote) : null,
  };
}

/** The Supabase connection, or null if the app has no Supabase settings (see .env.example). */
function createRemote(now: () => number) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;
  return createSupabaseRemote({
    url,
    publishableKey,
    fetch: (...args) => fetch(...args),
    sessions: kvSessionStore,
    now,
    readFile: (uri) => new File(uri).arrayBuffer(),
  });
}

/** Sync with Supabase: pins and logs, then photos. */
function createSync(
  db: ReturnType<typeof openDatabase>,
  now: () => number,
  pins: AppServices['pins'],
  photoQueue: PhotoQueue,
  photoDeletions: PhotoDeletionQueue,
  remote: NonNullable<ReturnType<typeof createRemote>>,
): NonNullable<AppServices['sync']> {
  const local = sqliteLocalSyncStore(db);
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
        discard: (path) => photoDeletions.add(path),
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
      // Delete photos of erased or cleared pins, and removed photos.
      const deletions = await deletePendingPhotos({ queue: photoDeletions, remover: remote, now: now() });
      const waits = [nextRetryAt, deletions.nextRetryAt].filter((t): t is number => t !== null);
      return { wakeAt: waits.length > 0 ? Math.min(...waits) : null, stuckPhotos: stuck };
    },
  };
}
