import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { feetToMeters, type Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW, fakeAlerts, fakeLocationService, fakeScreen, fix } from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

const HOME = { latitude: 43, longitude: -88 };
/** A spot this many feet north of home. */
const north = (ft: number) => fix(HOME.latitude + feetToMeters(ft) / 111_320, HOME.longitude);

const glass: Pin = {
  id: 'glass-1',
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: HOME.latitude,
  longitude: HOME.longitude,
  accuracyMeters: 5,
  approximate: false,
  createdAt: TEST_NOW,
  updatedAt: TEST_NOW,
  expiresAt: TEST_NOW + 86_400_000,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
};

async function renderWalkReady() {
  const location = fakeLocationService({ current: north(400) });
  const alerts = fakeAlerts();
  const pins = new InMemoryPinRepository([glass]);
  const screenLock = fakeScreen();
  await renderScreen(<HomeScreen />, { location, alerts, pins, screen: screenLock });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  await screen.findByTestId('pin-glass-1');
  const walkTo = async (ft: number) => {
    await act(async () => location.moveTo(north(ft)));
  };
  return { location, alerts, walkTo, screenLock };
}

describe('Walk mode', () => {
  it('starts and stops from a button on the map', async () => {
    await renderWalkReady();

    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));
    expect(screen.getByRole('button', { name: 'Stop walk' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Stop walk' }));
    expect(screen.getByRole('button', { name: 'Start walk' })).toBeTruthy();
  });

  it('gives a heads-up as you come within 100 ft of a pin', async () => {
    const { alerts, walkTo } = await renderWalkReady();
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await walkTo(150);
    expect(alerts.fire).not.toHaveBeenCalled();

    await walkTo(90);
    expect(await screen.findByText('Heads up: Glass ahead')).toBeTruthy();
    expect(alerts.fire).toHaveBeenCalledTimes(1);
    expect(alerts.fire).toHaveBeenCalledWith('Heads up: Glass ahead', 'vibration');
  });

  it('alerts once, not on every step while you stay near it', async () => {
    const { alerts, walkTo } = await renderWalkReady();
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await walkTo(90);
    await walkTo(60);
    await walkTo(20);

    expect(alerts.fire).toHaveBeenCalledTimes(1);
  });

  it('checks where you are the moment the walk starts', async () => {
    const { alerts, walkTo } = await renderWalkReady();
    await walkTo(50);
    expect(alerts.fire).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await waitFor(() => expect(alerts.fire).toHaveBeenCalledTimes(1));
  });

  it('gives no alerts when walk mode is off', async () => {
    const { alerts, walkTo } = await renderWalkReady();

    await walkTo(90);

    expect(alerts.fire).not.toHaveBeenCalled();
    expect(screen.queryByText(/Heads up/)).toBeNull();
  });

  it('stops alerting once the walk is stopped', async () => {
    const { alerts, walkTo } = await renderWalkReady();
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Stop walk' }));

    await walkTo(90);

    expect(alerts.fire).not.toHaveBeenCalled();
  });

  it('keeps the screen on during a walk, and lets it sleep again after', async () => {
    const { screenLock } = await renderWalkReady();

    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));
    expect(screenLock.keepAwake).toHaveBeenLastCalledWith(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Stop walk' }));
    expect(screenLock.keepAwake).toHaveBeenLastCalledWith(false);
  });

  it('says alerts only work with the app open, since background alerts are not built yet', async () => {
    await renderWalkReady();

    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    expect(screen.getByText(/keep the app open/i)).toBeTruthy();
  });
});
