import { act, screen, waitFor } from '@testing-library/react-native';
import type { Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW } from '../test-utils/fakes';
import { pickGlass } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

function fakeSync() {
  return { run: jest.fn(async () => {}) };
}

describe('Sync in the app', () => {
  it('syncs when the app opens', async () => {
    const sync = fakeSync();

    await renderScreen(<HomeScreen />, { sync });

    await waitFor(() => expect(sync.run).toHaveBeenCalled());
  });

  it('syncs right after a pin is saved', async () => {
    const sync = fakeSync();
    await renderScreen(<HomeScreen />, { sync });
    await waitFor(() => expect(sync.run).toHaveBeenCalledTimes(1));

    await pickGlass();

    await waitFor(() => expect(sync.run).toHaveBeenCalledTimes(2));
  });

  it('shows pins that came down from the server', async () => {
    const pins = new InMemoryPinRepository();
    const fromServer: Pin = {
      id: 'from-server',
      categoryId: 'found',
      optionId: 'poop',
      latitude: 43,
      longitude: -88,
      accuracyMeters: 5,
      approximate: false,
      createdAt: TEST_NOW,
      updatedAt: TEST_NOW,
      expiresAt: TEST_NOW + 86_400_000,
      state: 'live',
      ghostStrength: null,
      lastGhostPassAt: null,
      aggressionLevel: null,
      deleted: false,
    };
    const sync = {
      run: jest.fn(async () => {
        pins.pins.set(fromServer.id, fromServer);
      }),
    };

    await renderScreen(<HomeScreen />, { pins, sync });

    expect(await screen.findByTestId('pin-from-server')).toBeTruthy();
  });

  it('keeps working with no mark while syncing is fine', async () => {
    await renderScreen(<HomeScreen />, { sync: fakeSync() });
    await act(async () => {});

    expect(screen.queryByText(/not synced/i)).toBeNull();
  });

  it('retries a failed sync, then says "Not synced" after 5 failures in a row', async () => {
    jest.useFakeTimers();
    try {
      const sync = { run: jest.fn(async () => Promise.reject(new Error('offline'))) };
      await renderScreen(<HomeScreen />, { sync });

      for (let i = 0; i < 6; i++) {
        await act(async () => {
          jest.advanceTimersByTime(5 * 60_000);
        });
      }

      expect(sync.run).toHaveBeenCalledTimes(5);
      expect(screen.getByText(/not synced/i)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('works with no server set up at all', async () => {
    await renderScreen(<HomeScreen />, { sync: null });
    await act(async () => {});

    expect(screen.getByTestId('map')).toBeTruthy();
    expect(screen.queryByText(/not synced/i)).toBeNull();
  });
});
