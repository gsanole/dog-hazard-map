import { act, screen, waitFor } from '@testing-library/react-native';
import type { Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW } from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

const DAY = 24 * 60 * 60 * 1000;

function glassPin(overrides: Partial<Pin> = {}): Pin {
  return {
    id: 'glass-1',
    categoryId: 'hazard',
    optionId: 'glass',
    latitude: 43.001,
    longitude: -88.001,
    accuracyMeters: 5,
    approximate: false,
    createdAt: TEST_NOW - 20 * DAY,
    updatedAt: TEST_NOW - 20 * DAY,
    expiresAt: TEST_NOW - 6 * DAY,
    state: 'live',
    ghostStrength: null,
    lastGhostPassAt: null,
    aggressionLevel: null,
    lastReportAt: null,
    aggressionDecayFrom: null,
    photoPath: null,
    deleted: false,
    ...overrides,
  };
}

describe('Pin expiry and ghosts', () => {
  it('shows a pin past its expiry as a faded ghost when the app opens', async () => {
    await renderScreen(<HomeScreen />, { pins: new InMemoryPinRepository([glassPin()]) });

    const marker = await screen.findByTestId('pin-glass-1');
    await waitFor(() => expect(screen.getByTestId('pin-glass-1').props.opacity).toBeLessThan(1));
    expect(marker).toBeTruthy();
  });

  it('saves the change, so the pin stays a ghost', async () => {
    const pins = new InMemoryPinRepository([glassPin()]);

    await renderScreen(<HomeScreen />, { pins });

    await waitFor(() => expect(pins.pins.get('glass-1')).toMatchObject({ state: 'ghost', ghostStrength: 3 }));
  });

  it('draws a live pin at full strength', async () => {
    const pins = new InMemoryPinRepository([glassPin({ expiresAt: TEST_NOW + DAY })]);

    await renderScreen(<HomeScreen />, { pins });

    const marker = await screen.findByTestId('pin-glass-1');
    expect(marker.props.opacity).toBe(1);
  });

  it('turns a live pin into a ghost while the app is open, once its time comes', async () => {
    jest.useFakeTimers();
    try {
      const clock = { now: TEST_NOW };
      const pins = new InMemoryPinRepository([glassPin({ expiresAt: TEST_NOW + 90_000 })]);
      await renderScreen(<HomeScreen />, { pins, now: () => clock.now });
      await screen.findByTestId('pin-glass-1');
      expect(screen.getByTestId('pin-glass-1').props.opacity).toBe(1);

      clock.now += 2 * 60_000;
      await act(async () => {
        jest.advanceTimersByTime(2 * 60_000);
      });

      expect(screen.getByTestId('pin-glass-1').props.opacity).toBeLessThan(1);
      expect(pins.pins.get('glass-1')?.state).toBe('ghost');
    } finally {
      jest.useRealTimers();
    }
  });

  it('never shows cleared pins', async () => {
    await renderScreen(<HomeScreen />, {
      pins: new InMemoryPinRepository([glassPin({ id: 'gone', state: 'cleared' })]),
    });
    await act(async () => {});

    expect(screen.queryByTestId('pin-gone')).toBeNull();
  });
});
