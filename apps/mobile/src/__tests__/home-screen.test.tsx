import { screen, waitFor } from '@testing-library/react-native';
import type { Coordinates, LocationPermission, LocationService } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { renderScreen } from '../test-utils/renderScreen';

const here: Coordinates = { latitude: 43.0, longitude: -88.0, accuracyMeters: 10 };

type FakeLocationService = LocationService & {
  requestPermission: jest.Mock;
  getLastKnownPosition: jest.Mock;
  getCurrentPosition: jest.Mock;
};

function fakeLocationService(
  permission: LocationPermission,
  position: Coordinates | null = here,
  lastKnown: Coordinates | null = null,
): FakeLocationService {
  return {
    requestPermission: jest.fn().mockResolvedValue(permission),
    getLastKnownPosition: jest.fn().mockResolvedValue(lastKnown),
    getCurrentPosition: jest.fn().mockResolvedValue(position),
  };
}

/** A promise that never settles, like a GPS fix that hasn't arrived yet. */
const never = () => new Promise<never>(() => {});

async function renderHome(service: LocationService) {
  await renderScreen(<HomeScreen />, { location: service });
}

describe('Home screen', () => {
  it('shows the map', async () => {
    await renderHome(fakeLocationService('granted'));

    expect(screen.getByTestId('map')).toBeTruthy();
  });

  it('asks for location permission when it opens', async () => {
    const service = fakeLocationService('granted');

    await renderHome(service);

    await waitFor(() => expect(service.requestPermission).toHaveBeenCalledTimes(1));
  });

  describe('when location is allowed', () => {
    it('shows your location on the map', async () => {
      await renderHome(fakeLocationService('granted'));

      await waitFor(() => expect(screen.getByTestId('map').props.showsUserLocation).toBe(true));
    });

    it('centres the map on you', async () => {
      await renderHome(fakeLocationService('granted'));

      await waitFor(() => {
        const region = screen.getByTestId('map').props.region;
        expect(region.latitude).toBe(here.latitude);
        expect(region.longitude).toBe(here.longitude);
      });
    });

    it('does not show the location-off message', async () => {
      const service = fakeLocationService('granted');
      await renderHome(service);
      await waitFor(() => expect(service.getCurrentPosition).toHaveBeenCalled());

      expect(screen.queryByText(/location is off/i)).toBeNull();
    });
  });

  describe('when location is denied', () => {
    it('still shows the map', async () => {
      await renderHome(fakeLocationService('denied'));

      expect(screen.getByTestId('map')).toBeTruthy();
    });

    it('explains what stops working', async () => {
      await renderHome(fakeLocationService('denied'));

      expect(await screen.findByText(/location is off/i)).toBeTruthy();
    });

    it('does not try to read your position', async () => {
      const service = fakeLocationService('denied');
      await renderHome(service);
      await screen.findByText(/location is off/i);

      expect(service.getLastKnownPosition).not.toHaveBeenCalled();
      expect(service.getCurrentPosition).not.toHaveBeenCalled();
      expect(screen.getByTestId('map').props.showsUserLocation).toBe(false);
    });
  });

  describe('opening quickly on where you were last', () => {
    const lastSeen: Coordinates = { latitude: 43.01, longitude: -88.01, accuracyMeters: 50 };
    const centreOfMap = () => {
      const { latitude, longitude } = screen.getByTestId('map').props.region ?? {};
      return { latitude, longitude };
    };

    it('centres on your last known position before a fresh fix arrives', async () => {
      const service = fakeLocationService('granted', here, lastSeen);
      service.getCurrentPosition.mockImplementation(never);

      await renderHome(service);

      await waitFor(() =>
        expect(centreOfMap()).toEqual({ latitude: lastSeen.latitude, longitude: lastSeen.longitude }),
      );
    });

    it('moves to the fresh fix when it arrives', async () => {
      await renderHome(fakeLocationService('granted', here, lastSeen));

      await waitFor(() =>
        expect(centreOfMap()).toEqual({ latitude: here.latitude, longitude: here.longitude }),
      );
    });

    it('waits for the fresh fix when the phone has no last known position', async () => {
      await renderHome(fakeLocationService('granted', here, null));

      await waitFor(() =>
        expect(centreOfMap()).toEqual({ latitude: here.latitude, longitude: here.longitude }),
      );
    });

    it('stays on the last known position if no fresh fix comes', async () => {
      const service = fakeLocationService('granted', null, lastSeen);
      await renderHome(service);
      await waitFor(() => expect(service.getCurrentPosition).toHaveBeenCalled());

      expect(centreOfMap()).toEqual({ latitude: lastSeen.latitude, longitude: lastSeen.longitude });
    });
  });
});
