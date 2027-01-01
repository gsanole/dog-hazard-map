import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import {
  InMemoryBehaviorLogRepository,
  InMemoryPinRepository,
  TEST_NOW,
  fakeHaptics,
  fakeLocationService,
  fix,
} from '../test-utils/fakes';
import { pickGlass, pickSniffedHard } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

// The map test double turns any screen point into this coordinate (see jest.setup.ts).
const PRESS_COORDINATE = { latitude: 40.5, longitude: -80.5 };

async function renderReady(services: Parameters<typeof renderScreen>[1] = {}) {
  const location = services.location ?? fakeLocationService({ current: fix(43, -88) });
  const result = await renderScreen(<HomeScreen />, { ...services, location });
  // Wait until the phone's fix has arrived and the screen is following it.
  await waitFor(() => expect((location as ReturnType<typeof fakeLocationService>).watchPosition).toHaveBeenCalled());
  return result;
}

describe('Saving a pin from the radial menu', () => {
  it('saves a Hazard pin at your current GPS fix', async () => {
    const pins = new InMemoryPinRepository();
    await renderReady({ pins });

    await pickGlass();

    await waitFor(() => expect(pins.save).toHaveBeenCalledTimes(1));
    expect(pins.save.mock.calls[0][0]).toMatchObject({
      categoryId: 'hazard',
      optionId: 'glass',
      latitude: 43,
      longitude: -88,
      approximate: false,
      state: 'live',
      createdAt: TEST_NOW,
    });
  });

  it('shows the new pin on the map', async () => {
    await renderReady();

    await pickGlass();

    expect(await screen.findByTestId('pin-id-1')).toBeTruthy();
  });

  it('confirms with one haptic tap', async () => {
    const haptics = fakeHaptics();
    await renderReady({ haptics });

    await pickGlass();

    await waitFor(() => expect(haptics.confirm).toHaveBeenCalledTimes(1));
  });

  it('says what was saved and offers Undo', async () => {
    await renderReady();

    await pickGlass();

    expect(await screen.findByText('Saved: Glass')).toBeTruthy();
    expect(screen.getByRole('button', { name: /undo/i })).toBeTruthy();
  });

  it('says how long the pin will stay live', async () => {
    await renderReady();

    await pickGlass();

    expect(await screen.findByText(/expires in 2 weeks/)).toBeTruthy();
  });

  it('erases the pin completely when you tap Undo', async () => {
    const pins = new InMemoryPinRepository();
    await renderReady({ pins });
    await pickGlass();
    await screen.findByTestId('pin-id-1');

    await fireEvent.press(screen.getByRole('button', { name: /undo/i }));

    await waitFor(() => expect(pins.erase).toHaveBeenCalledWith('id-1', TEST_NOW));
    await waitFor(() => expect(screen.queryByTestId('pin-id-1')).toBeNull());
    expect(screen.queryByText('Saved: Glass')).toBeNull();
    expect(pins.pins.size).toBe(0);
  });

  it('takes the Undo away after 5 seconds', async () => {
    jest.useFakeTimers();
    try {
      await renderReady();
      await pickGlass();
      await screen.findByText('Saved: Glass');

      await act(async () => {
        jest.advanceTimersByTime(5_100);
      });

      expect(screen.queryByText('Saved: Glass')).toBeNull();
      expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
      expect(screen.getByTestId('pin-id-1')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows pins saved earlier when the app opens', async () => {
    const earlier: Pin = {
      id: 'old-1',
      categoryId: 'found',
      optionId: 'poop',
      latitude: 43.001,
      longitude: -88.001,
      accuracyMeters: 5,
      approximate: false,
      createdAt: TEST_NOW - 60_000,
      updatedAt: TEST_NOW - 60_000,
      expiresAt: null,
      state: 'live',
      ghostStrength: null,
      lastGhostPassAt: null,
      aggressionLevel: null,
      lastReportAt: null,
      aggressionDecayFrom: null,
      photoPath: null,
      deleted: false,
    };

    await renderReady({ pins: new InMemoryPinRepository([earlier]) });

    expect(await screen.findByTestId('pin-old-1')).toBeTruthy();
  });

  describe('when there is no fresh GPS fix', () => {
    it('places the pin where you pressed and marks it approximate', async () => {
      const pins = new InMemoryPinRepository();
      const stale = fix(43, -88, { timestamp: TEST_NOW - 5 * 60_000 });
      await renderReady({ pins, location: fakeLocationService({ current: stale }) });

      await pickGlass();

      await waitFor(() => expect(pins.save).toHaveBeenCalled());
      expect(pins.save.mock.calls[0][0]).toMatchObject({ ...PRESS_COORDINATE, approximate: true });
    });

    it('says the spot is approximate', async () => {
      const stale = fix(43, -88, { timestamp: TEST_NOW - 5 * 60_000 });
      await renderReady({ location: fakeLocationService({ current: stale }) });

      await pickGlass();

      expect(await screen.findByText(/approximate spot/i)).toBeTruthy();
    });
  });

  describe('Dog behavior', () => {
    it('saves a private behavior log, not a pin', async () => {
      const pins = new InMemoryPinRepository();
      const behaviorLogs = new InMemoryBehaviorLogRepository();
      await renderReady({ pins, behaviorLogs });

      await pickSniffedHard();

      await waitFor(() => expect(behaviorLogs.save).toHaveBeenCalledTimes(1));
      expect(behaviorLogs.save.mock.calls[0][0]).toMatchObject({ optionId: 'sniffed-hard', latitude: 43 });
      expect(pins.save).not.toHaveBeenCalled();
    });

    it('keeps it off the map', async () => {
      await renderReady();

      await pickSniffedHard();
      await screen.findByText('Logged: Sniffed hard');

      expect(screen.queryByTestId('pin-id-1')).toBeNull();
    });

    it('can be undone too', async () => {
      const behaviorLogs = new InMemoryBehaviorLogRepository();
      await renderReady({ behaviorLogs });
      await pickSniffedHard();
      await screen.findByText('Logged: Sniffed hard');

      await fireEvent.press(screen.getByRole('button', { name: /undo/i }));

      await waitFor(() => expect(behaviorLogs.erase).toHaveBeenCalledWith('id-1', TEST_NOW));
    });
  });
});
