import { act, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { fakeLocationService, fix } from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

const here = fix(43.0, -88.0);
const centreOfMap = () => {
  const { latitude, longitude } = screen.getByTestId('map').props.region ?? {};
  return { latitude, longitude };
};
/** A promise that never settles, like a GPS fix that hasn't arrived yet. */
const never = () => new Promise<never>(() => {});

describe('Home screen', () => {
  it('shows the map', async () => {
    await renderScreen(<HomeScreen />);

    expect(screen.getByTestId('map')).toBeTruthy();
  });

  it('asks for location permission when it opens', async () => {
    const location = fakeLocationService();

    await renderScreen(<HomeScreen />, { location });

    await waitFor(() => expect(location.requestPermission).toHaveBeenCalledTimes(1));
  });

  describe('when location is allowed', () => {
    it('shows your location on the map', async () => {
      await renderScreen(<HomeScreen />);

      await waitFor(() => expect(screen.getByTestId('map').props.showsUserLocation).toBe(true));
    });

    it('centres the map on you', async () => {
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ current: here }) });

      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.0, longitude: -88.0 }));
    });

    it('does not show the location-off message', async () => {
      const location = fakeLocationService();
      await renderScreen(<HomeScreen />, { location });
      await waitFor(() => expect(location.getCurrentPosition).toHaveBeenCalled());

      expect(screen.queryByText(/location is off/i)).toBeNull();
    });

    it('keeps following your position as you move', async () => {
      const location = fakeLocationService();
      await renderScreen(<HomeScreen />, { location });

      await waitFor(() => expect(location.watchPosition).toHaveBeenCalledTimes(1));
    });

    it('does not pull the map back to you every time you move', async () => {
      const location = fakeLocationService({ current: here });
      await renderScreen(<HomeScreen />, { location });
      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.0, longitude: -88.0 }));
      await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());

      await act(async () => location.moveTo(fix(43.002, -88.002)));

      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.0, longitude: -88.0 }));
    });
  });

  describe('when location is denied', () => {
    it('still shows the map', async () => {
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ permission: 'denied' }) });

      expect(screen.getByTestId('map')).toBeTruthy();
    });

    it('explains what stops working', async () => {
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ permission: 'denied' }) });

      expect(await screen.findByText(/location is off/i)).toBeTruthy();
    });

    it('does not try to read your position', async () => {
      const location = fakeLocationService({ permission: 'denied' });
      await renderScreen(<HomeScreen />, { location });
      await screen.findByText(/location is off/i);

      expect(location.getLastKnownPosition).not.toHaveBeenCalled();
      expect(location.getCurrentPosition).not.toHaveBeenCalled();
      expect(location.watchPosition).not.toHaveBeenCalled();
      expect(screen.getByTestId('map').props.showsUserLocation).toBe(false);
    });
  });

  describe('opening quickly on where you were last', () => {
    const lastSeen = fix(43.01, -88.01, { accuracyMeters: 50 });

    it('centres on your last known position before a fresh fix arrives', async () => {
      const location = fakeLocationService({ current: here, lastKnown: lastSeen });
      location.getCurrentPosition.mockImplementation(never);

      await renderScreen(<HomeScreen />, { location });

      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.01, longitude: -88.01 }));
    });

    it('moves to the fresh fix when it arrives', async () => {
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ current: here, lastKnown: lastSeen }) });

      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.0, longitude: -88.0 }));
    });

    it('waits for the fresh fix when the phone has no last known position', async () => {
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ current: here, lastKnown: null }) });

      await waitFor(() => expect(centreOfMap()).toEqual({ latitude: 43.0, longitude: -88.0 }));
    });

    it('stays on the last known position if no fresh fix comes', async () => {
      const location = fakeLocationService({ current: null, lastKnown: lastSeen });
      await renderScreen(<HomeScreen />, { location });
      await waitFor(() => expect(location.getCurrentPosition).toHaveBeenCalled());

      expect(centreOfMap()).toEqual({ latitude: 43.01, longitude: -88.01 });
    });
  });
});
