import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import {
  InMemoryBehaviorLogRepository,
  InMemoryPinRepository,
  fakeLocationService,
  fix,
} from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

async function renderReady(extra: Parameters<typeof renderScreen>[1] = {}) {
  const location = fakeLocationService({ current: fix(43, -88) });
  const pins = new InMemoryPinRepository();
  const behaviorLogs = new InMemoryBehaviorLogRepository();
  await renderScreen(<HomeScreen />, { location, pins, behaviorLogs, ...extra });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return { pins, behaviorLogs, location };
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Log here (logging without the gesture)', () => {
  it('opens a list of what you can log, with Social not ready yet', async () => {
    await renderReady();

    await press('Log here');

    expect(screen.getByText('What did you find?')).toBeTruthy();
    expect(screen.getByText('At your location')).toBeTruthy();
    for (const name of ['Hazard', 'Found', 'Dog behavior']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Social' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('one tap on an option saves it where you are, with the usual Saved card', async () => {
    const { pins } = await renderReady();
    await press('Log here');
    await press('Hazard');

    await press('Glass');

    expect(await screen.findByText('Saved: Glass')).toBeTruthy();
    expect(pins.pins.get('id-1')).toMatchObject({ optionId: 'glass', latitude: 43, longitude: -88, approximate: false });
    expect(screen.queryByText('What did you find?')).toBeNull();
    expect(screen.getByRole('button', { name: /undo/i })).toBeTruthy();
  });

  it('logs a dog behavior the same way', async () => {
    const { behaviorLogs } = await renderReady();
    await press('Log here');
    await press('Dog behavior');

    await press('Sniffed hard');

    await waitFor(() => expect(behaviorLogs.logs.get('id-1')).toMatchObject({ optionId: 'sniffed-hard' }));
  });

  it('Back goes to the list, and Close puts it away', async () => {
    await renderReady();
    await press('Log here');
    await press('Found');
    expect(screen.getByRole('button', { name: 'Poop' })).toBeTruthy();

    await press('Back');
    expect(screen.getByText('What did you find?')).toBeTruthy();

    await press('Close');
    expect(screen.queryByText('What did you find?')).toBeNull();
  });

  it('Change lets you choose the spot on the map, and that spot counts as exact', async () => {
    const { pins } = await renderReady();
    await press('Log here');

    await press('Change where');
    expect(screen.getByText('Drag the map to the spot')).toBeTruthy();
    await press('Use this spot');

    expect(screen.getByText('At the spot you chose')).toBeTruthy();
    await press('Hazard');
    await press('Glass');

    // The test map says the middle of the screen is 40.5, -80.5.
    await waitFor(() => expect(pins.pins.get('id-1')).toMatchObject({ latitude: 40.5, longitude: -80.5, approximate: false }));
  });

  it('with location off, it starts by asking you to choose the spot', async () => {
    const location = fakeLocationService({ permission: 'denied' });
    await renderScreen(<HomeScreen />, { location });
    await waitFor(() => expect(location.requestPermission).toHaveBeenCalled());

    await press('Log here');

    expect(screen.getByText('Drag the map to the spot')).toBeTruthy();
  });

  it('tells VoiceOver users about Log here on the map itself', async () => {
    await renderReady();

    expect(screen.getByLabelText('Map').props.accessibilityHint).toMatch(/Log here/);
  });
});
