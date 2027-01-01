import * as Crypto from 'expo-crypto';
import * as ExpoHaptics from 'expo-haptics';
import { expoLocationService } from '../location/expoLocationService';
import { openDatabase } from '../storage/database';
import { sqliteBehaviorLogRepository, sqlitePinRepository } from '../storage/sqliteRepositories';
import type { AppServices } from './AppServices';

/** The real services, for the running app. Tests use test-utils instead. */
export function createRealServices(): AppServices {
  const db = openDatabase();
  return {
    location: expoLocationService,
    pins: sqlitePinRepository(db),
    behaviorLogs: sqliteBehaviorLogRepository(db),
    haptics: {
      confirm() {
        ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success).catch(() => {});
      },
    },
    now: () => Date.now(),
    newId: () => Crypto.randomUUID(),
  };
}
