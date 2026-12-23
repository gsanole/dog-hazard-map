import { render, screen, waitFor } from '@testing-library/react-native';
import type { Coordinates, LocationPermission, LocationService } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { LocationServiceProvider } from '../location/LocationServiceContext';

const here: Coordinates = { latitude: 43.0, longitude: -88.0, accuracyMeters: 10 };

function fakeLocationService(
  permission: LocationPermission,
  position: Coordinates | null = here,
): LocationService & { requestPermission: jest.Mock; getCurrentPosition: jest.Mock } {
  return {
    requestPermission: jest.fn().mockResolvedValue(permission),
    getCurrentPosition: jest.fn().mockResolvedValue(position),
  };
}

async function renderHome(service: LocationService) {
  await render(
    <LocationServiceProvider service={service}>
      <HomeScreen />
    </LocationServiceProvider>,
  );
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

      expect(service.getCurrentPosition).not.toHaveBeenCalled();
      expect(screen.getByTestId('map').props.showsUserLocation).toBe(false);
    });
  });
});
