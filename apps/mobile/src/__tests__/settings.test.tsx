import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { feetToMeters, type Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import {
  InMemoryPinRepository,
  InMemorySettingsStore,
  TEST_NOW,
  fakeAlerts,
  fakeLocationService,
  fix,
} from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

const HOME = { latitude: 43, longitude: -88 };
const north = (ft: number) => fix(HOME.latitude + feetToMeters(ft) / 111_320, HOME.longitude);

async function renderWithSettings(settings = new InMemorySettingsStore(), extra: Parameters<typeof renderScreen>[1] = {}) {
  const location = fakeLocationService({ current: north(400) });
  await renderScreen(<HomeScreen />, { location, settings, ...extra });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return { settings, location };
}

const openSettings = () => fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
const selected = (name: string) => screen.getByRole('button', { name }).props.accessibilityState?.selected;

describe('Settings', () => {
  it('opens from a button on the map, showing the defaults', async () => {
    await renderWithSettings();

    await openSettings();

    expect(screen.getByText('100 ft')).toBeTruthy();
    expect(selected('Vibration')).toBe(true);
  });

  it('shows what was saved before', async () => {
    await renderWithSettings(new InMemorySettingsStore({ alertDistanceFt: 200, alertType: 'both' }));

    await openSettings();

    expect(await screen.findByText('200 ft')).toBeTruthy();
    expect(selected('Both')).toBe(true);
  });

  it('the distance dial moves in 25 ft steps and is saved', async () => {
    const { settings } = await renderWithSettings();
    await openSettings();

    await fireEvent.press(screen.getByRole('button', { name: 'Increase alert distance' }));

    expect(screen.getByText('125 ft')).toBeTruthy();
    await waitFor(() => expect(settings.saved).toEqual({ alertDistanceFt: 125, alertType: 'vibration' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Decrease alert distance' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease alert distance' }));
    expect(screen.getByText('75 ft')).toBeTruthy();
  });

  it('stops at 300 ft', async () => {
    await renderWithSettings(new InMemorySettingsStore({ alertDistanceFt: 300, alertType: 'vibration' }));
    await openSettings();
    await screen.findByText('300 ft');

    await fireEvent.press(screen.getByRole('button', { name: 'Increase alert distance' }));

    expect(screen.getByText('300 ft')).toBeTruthy();
  });

  it('choosing sound saves it and asks permission to play sounds', async () => {
    const alerts = fakeAlerts(true);
    const { settings } = await renderWithSettings(undefined, { alerts });
    await openSettings();

    await fireEvent.press(screen.getByRole('button', { name: 'Sound' }));

    await waitFor(() => expect(settings.saved?.alertType).toBe('sound'));
    expect(alerts.allowSound).toHaveBeenCalled();
    expect(selected('Sound')).toBe(true);
    expect(screen.queryByText(/turn on notifications/i)).toBeNull();
  });

  it('says how to fix it when sound permission is refused', async () => {
    await renderWithSettings(undefined, { alerts: fakeAlerts(false) });
    await openSettings();

    await fireEvent.press(screen.getByRole('button', { name: 'Both' }));

    expect(await screen.findByText(/turn on notifications/i)).toBeTruthy();
  });

  it('Done closes it', async () => {
    await renderWithSettings();
    await openSettings();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    expect(screen.queryByText('100 ft')).toBeNull();
  });
});

describe('Walk mode follows the settings', () => {
  const glass: Pin = {
    id: 'glass-1',
    categoryId: 'hazard',
    optionId: 'glass',
    ...HOME,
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

  it('alerts at the distance set on the dial, with the chosen alert type (AC-A10)', async () => {
    const alerts = fakeAlerts();
    const { location } = await renderWithSettings(new InMemorySettingsStore({ alertDistanceFt: 150, alertType: 'both' }), {
      alerts,
      pins: new InMemoryPinRepository([glass]),
    });
    await screen.findByTestId('pin-glass-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await act(async () => location.moveTo(north(160)));
    expect(alerts.fire).not.toHaveBeenCalled();

    await act(async () => location.moveTo(north(140)));
    expect(alerts.fire).toHaveBeenCalledWith('Heads up: Glass ahead', 'both');
  });
});
