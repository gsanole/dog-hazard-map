import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { InMemoryOnboardingStore, fakeLocationService, fix } from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

async function launch(onboarding: InMemoryOnboardingStore) {
  const location = fakeLocationService({ current: fix(43, -88) });
  await renderScreen(<HomeScreen />, { location, onboarding });
  return { location, onboarding };
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('First launch', () => {
  it('opens on the welcome screen and does not ask for location yet', async () => {
    const { location } = await launch(new InMemoryOnboardingStore(null));

    expect(await screen.findByText('Dog Hazard Map')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Get started' })).toBeTruthy();
    expect(location.requestPermission).not.toHaveBeenCalled();
  });

  it('walks through the three lessons, then explains location', async () => {
    await launch(new InMemoryOnboardingStore(null));
    await screen.findByRole('button', { name: 'Get started' });

    await press('Get started');
    expect(screen.getByText('Press and hold anywhere')).toBeTruthy();
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();

    await press('Next');
    expect(screen.getByText('Slide out to a category')).toBeTruthy();

    await press('Next');
    expect(screen.getByText('Back to the middle, then pick')).toBeTruthy();

    await press('Try it on the map');
    expect(screen.getByText('Show where you are on the map')).toBeTruthy();
  });

  it('Skip jumps straight to the location screen', async () => {
    await launch(new InMemoryOnboardingStore(null));
    await screen.findByRole('button', { name: 'Get started' });
    await press('Get started');

    await press('Skip');

    expect(screen.getByText('Show where you are on the map')).toBeTruthy();
  });

  it('Continue asks iPhone for location, then opens the map for good', async () => {
    const { location, onboarding } = await launch(new InMemoryOnboardingStore(null));
    await screen.findByRole('button', { name: 'Get started' });
    await press('Get started');
    await press('Skip');

    await press('Continue');

    await waitFor(() => expect(location.requestPermission).toHaveBeenCalled());
    expect(onboarding.saved).toEqual({ done: true, locationLater: false });
    expect(screen.queryByText('Show where you are on the map')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start walk' })).toBeTruthy();
  });

  it('Not now skips the prompt, and the map offers to turn location on later', async () => {
    const { location, onboarding } = await launch(new InMemoryOnboardingStore(null));
    await screen.findByRole('button', { name: 'Get started' });
    await press('Get started');
    await press('Skip');

    await press("Not now: I'll press where things are");

    expect(onboarding.saved).toEqual({ done: true, locationLater: true });
    expect(location.requestPermission).not.toHaveBeenCalled();
    expect(await screen.findByText('Location is off for now')).toBeTruthy();

    await press('Turn on location');

    await waitFor(() => expect(location.requestPermission).toHaveBeenCalled());
    expect(onboarding.saved).toEqual({ done: true, locationLater: false });
    expect(screen.queryByText('Location is off for now')).toBeNull();
  });
});

describe('Later launches', () => {
  it('go straight to the map and ask for location as before', async () => {
    const { location } = await launch(new InMemoryOnboardingStore({ done: true, locationLater: false }));

    await waitFor(() => expect(location.requestPermission).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Get started' })).toBeNull();
  });

  it('keep location off if they chose Not now', async () => {
    const { location } = await launch(new InMemoryOnboardingStore({ done: true, locationLater: true }));

    expect(await screen.findByText('Location is off for now')).toBeTruthy();
    expect(location.requestPermission).not.toHaveBeenCalled();
  });
});
