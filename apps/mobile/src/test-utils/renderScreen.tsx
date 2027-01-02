import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { render } from '@testing-library/react-native';
import { AppServicesProvider, type AppServices } from '../services/AppServices';
import { ThemeProvider } from '../theme/useTheme';
import {
  InMemoryBehaviorLogRepository,
  InMemoryPhotoDeletionQueue,
  InMemoryPhotoQueue,
  InMemoryOnboardingStore,
  InMemorySettingsStore,
  InMemoryPinRepository,
  TEST_NOW,
  fakeAccount,
  fakeAlerts,
  fakeCamera,
  fakeHaptics,
  fakeLocationService,
  fakeScreen,
  sequentialIds,
} from './fakes';

/** Fake services for a test. Pass only the ones the test cares about. */
export function testServices(overrides: Partial<AppServices> = {}): AppServices {
  return {
    location: fakeLocationService(),
    pins: new InMemoryPinRepository(),
    behaviorLogs: new InMemoryBehaviorLogRepository(),
    haptics: fakeHaptics(),
    now: () => TEST_NOW,
    newId: sequentialIds(),
    alerts: fakeAlerts(),
    settings: new InMemorySettingsStore(),
    onboarding: new InMemoryOnboardingStore(),
    photoSource: jest.fn(async () => null),
    photoDeletions: new InMemoryPhotoDeletionQueue(),
    account: fakeAccount(),
    screen: fakeScreen(),
    camera: fakeCamera(),
    photoQueue: new InMemoryPhotoQueue(),
    sync: null,
    ...overrides,
  };
}

/** Renders a screen inside the same providers the app's root layout uses. */
export async function renderScreen(ui: ReactElement, services: Partial<AppServices> = {}) {
  const all = testServices(services);
  const result = await render(
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <ThemeProvider>
        <AppServicesProvider services={all}>{ui}</AppServicesProvider>
      </ThemeProvider>
    </GestureHandlerRootView>,
  );
  return { ...result, services: all };
}
