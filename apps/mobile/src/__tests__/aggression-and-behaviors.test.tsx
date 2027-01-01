import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { feetToMeters, type Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW, fakeAlerts, fakeLocationService, fix } from '../test-utils/fakes';
import { pickAggressive, pickSniffedHard } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

const DAY = 24 * 60 * 60 * 1000;
const HOME = { latitude: 43, longitude: -88 };
const north = (ft: number) => fix(HOME.latitude + feetToMeters(ft) / 111_320, HOME.longitude);

const basePin = (over: Partial<Pin>): Pin => ({
  id: 'p',
  categoryId: 'hazard',
  optionId: 'glass',
  ...HOME,
  accuracyMeters: 5,
  approximate: false,
  createdAt: TEST_NOW - 3 * DAY,
  updatedAt: TEST_NOW - 3 * DAY,
  expiresAt: TEST_NOW + DAY,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
  ...over,
});

const dog = (over: Partial<Pin> = {}) =>
  basePin({
    id: 'dog-1',
    optionId: 'aggressive-animal',
    expiresAt: null,
    aggressionLevel: 3,
    lastReportAt: TEST_NOW - 3 * DAY,
    aggressionDecayFrom: TEST_NOW - 3 * DAY,
    ...over,
  });

async function renderAt(where: ReturnType<typeof fix>, pins: InMemoryPinRepository, extra = {}) {
  const location = fakeLocationService({ current: where });
  const result = await renderScreen(<HomeScreen />, { location, pins, ...extra });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return { ...result, location };
}

/** The colour of a pin's dot on the map. */
const markerColor = (id: string) => {
  const marker = screen.getByTestId(`pin-${id}`);
  const dot = marker.children[0] as unknown as { props: { style: Parameters<typeof StyleSheet.flatten>[0] } };
  return (StyleSheet.flatten(dot.props.style) as { backgroundColor?: string }).backgroundColor;
};

describe('Reporting an aggressive animal', () => {
  it('a report near an existing pin raises its level instead of adding a pin', async () => {
    const pins = new InMemoryPinRepository([dog()]);
    await renderAt(north(40), pins);
    await screen.findByTestId('pin-dog-1');

    await pickAggressive();

    expect(await screen.findByText('Reported again: level 4')).toBeTruthy();
    await waitFor(() => expect(pins.pins.get('dog-1')?.aggressionLevel).toBe(4));
    expect(pins.pins.size).toBe(1);
  });

  it('turns the pin red at level 4', async () => {
    const pins = new InMemoryPinRepository([dog()]);
    await renderAt(north(40), pins);
    await screen.findByTestId('pin-dog-1');
    const before = markerColor('dog-1');

    await pickAggressive();
    await screen.findByText('Reported again: level 4');

    expect(markerColor('dog-1')).not.toBe(before);
  });

  it('a second report the same day is noted, not counted', async () => {
    const pins = new InMemoryPinRepository([dog({ lastReportAt: TEST_NOW - 60_000 })]);
    await renderAt(north(10), pins);
    await screen.findByTestId('pin-dog-1');

    await pickAggressive();

    expect(await screen.findByText('Already reported today')).toBeTruthy();
    expect(pins.pins.get('dog-1')?.aggressionLevel).toBe(3);
    expect(pins.save).not.toHaveBeenCalled();
  });

  it('undo puts the level back', async () => {
    const pins = new InMemoryPinRepository([dog()]);
    await renderAt(north(40), pins);
    await screen.findByTestId('pin-dog-1');
    await pickAggressive();
    await screen.findByText('Reported again: level 4');

    await fireEvent.press(screen.getByRole('button', { name: /undo/i }));

    await waitFor(() => expect(pins.pins.get('dog-1')?.aggressionLevel).toBe(3));
    expect(pins.pins.get('dog-1')?.updatedAt).toBe(TEST_NOW);
    expect(screen.getByTestId('pin-dog-1')).toBeTruthy();
  });

  it('a report far from any pin makes a new one at level 1', async () => {
    const pins = new InMemoryPinRepository([dog()]);
    await renderAt(north(500), pins);
    await screen.findByTestId('pin-dog-1');

    await pickAggressive();

    expect(await screen.findByText('Saved: Aggressive or dangerous animal')).toBeTruthy();
    await waitFor(() => expect(pins.pins.get('id-1')?.aggressionLevel).toBe(1));
  });
});

describe('Behaviors near a pin', () => {
  it('a counting behavior within 75 ft revives a ghost', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g', state: 'ghost', ghostStrength: 1, expiresAt: TEST_NOW - DAY })]);
    await renderAt(north(30), pins);
    await screen.findByTestId('pin-g');

    await pickSniffedHard();

    await waitFor(() => expect(pins.pins.get('g')).toMatchObject({ state: 'live', ghostStrength: null }));
    expect(await screen.findByText(/brought back Glass nearby/)).toBeTruthy();
    expect(screen.getByTestId('pin-g').props.opacity).toBe(1);
  });

  it('restarts a nearby live pin’s expiry', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g' })]);
    await renderAt(north(30), pins);
    await screen.findByTestId('pin-g');

    await pickSniffedHard();

    await waitFor(() => expect(pins.pins.get('g')?.expiresAt).toBe(TEST_NOW + 14 * DAY));
    expect(await screen.findByText(/refreshed Glass nearby/)).toBeTruthy();
  });

  it('undo takes the refresh back along with the log', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g' })]);
    await renderAt(north(30), pins);
    await screen.findByTestId('pin-g');
    await pickSniffedHard();
    await screen.findByText(/refreshed Glass nearby/);

    await fireEvent.press(screen.getByRole('button', { name: /undo/i }));

    await waitFor(() => expect(pins.pins.get('g')?.expiresAt).toBe(TEST_NOW + DAY));
  });
});

describe('Ghost passes during a walk', () => {
  it('walking past a ghost without logging anything weakens it', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g', state: 'ghost', ghostStrength: 3, expiresAt: TEST_NOW - DAY })]);
    const { location } = await renderAt(north(300), pins, { alerts: fakeAlerts() });
    await screen.findByTestId('pin-g');
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await act(async () => location.moveTo(north(80)));
    await act(async () => location.moveTo(north(200)));

    await waitFor(() => expect(pins.pins.get('g')?.ghostStrength).toBe(2));
  });

  it('passes do not count with walk mode off (AC-G7)', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g', state: 'ghost', ghostStrength: 3, expiresAt: TEST_NOW - DAY })]);
    const { location } = await renderAt(north(300), pins);
    await screen.findByTestId('pin-g');

    await act(async () => location.moveTo(north(80)));
    await act(async () => location.moveTo(north(200)));

    expect(pins.pins.get('g')?.ghostStrength).toBe(3);
  });

  it('a ghost at strength 1 disappears after an ignored pass', async () => {
    const pins = new InMemoryPinRepository([basePin({ id: 'g', state: 'ghost', ghostStrength: 1, expiresAt: TEST_NOW - DAY })]);
    const { location } = await renderAt(north(300), pins, { alerts: fakeAlerts() });
    await screen.findByTestId('pin-g');
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));

    await act(async () => location.moveTo(north(80)));
    await act(async () => location.moveTo(north(200)));

    await waitFor(() => expect(screen.queryByTestId('pin-g')).toBeNull());
  });
});
