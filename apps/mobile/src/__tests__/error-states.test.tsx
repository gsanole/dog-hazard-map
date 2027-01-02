import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW, fakeAlerts, fakeLocationService, fix } from '../test-utils/fakes';
import { pickGlass } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

/** A clock the test moves by hand, with the app's once-a-second check driven by fake timers. */
function testClock() {
  const clock = { value: TEST_NOW };
  const advance = async (ms: number) => {
    clock.value += ms;
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  };
  return { now: () => clock.value, clock, advance };
}

const rough = (lat = 43) => ({ ...fix(lat, -88), accuracyMeters: 300 });

describe('GPS lost on a walk', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  async function startWalk() {
    const { now, advance, clock } = testClock();
    const location = fakeLocationService({ current: fix(43, -88) });
    const alerts = fakeAlerts();
    await renderScreen(<HomeScreen />, { location, alerts, now });
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));
    const reading = async (f: ReturnType<typeof fix>) => {
      await act(async () => location.moveTo({ ...f, timestamp: clock.value }));
    };
    return { advance, alerts, reading };
  }

  it('says alerts are paused, and buzzes once, after 30 seconds of rough readings', async () => {
    const { advance, alerts, reading } = await startWalk();

    await reading(rough());
    await advance(29_000);
    expect(screen.queryByText('Waiting for GPS · alerts paused')).toBeNull();

    await advance(2_000);
    expect(screen.getByText('Waiting for GPS · alerts paused')).toBeTruthy();
    expect(alerts.fire).toHaveBeenCalledWith('Alerts paused: waiting for GPS', 'vibration');

    await advance(10_000);
    expect(alerts.fire).toHaveBeenCalledTimes(1);
  });

  it('goes away when a good reading arrives', async () => {
    const { advance, reading } = await startWalk();
    await reading(rough());
    await advance(31_000);
    expect(screen.getByText('Waiting for GPS · alerts paused')).toBeTruthy();

    await reading(fix(43.0001, -88));
    await advance(1_000);

    expect(screen.queryByText('Waiting for GPS · alerts paused')).toBeNull();
  });

  it('standing still with good GPS is not lost signal', async () => {
    const { advance } = await startWalk();

    await advance(120_000);

    expect(screen.queryByText(/alerts paused/)).toBeNull();
  });

  it('is never shown when not walking', async () => {
    const { now, advance } = testClock();
    const location = fakeLocationService({ current: fix(43, -88) });
    await renderScreen(<HomeScreen />, { location, now });
    await act(async () => {});
    await act(async () => location.moveTo(rough()));

    await advance(60_000);

    expect(screen.queryByText(/alerts paused/)).toBeNull();
  });
});

describe('Finding your location', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('says so after 15 seconds with no fix, and goes when one arrives', async () => {
    const { now, advance, clock } = testClock();
    const location = fakeLocationService({ current: null });
    await renderScreen(<HomeScreen />, { location, now });
    await act(async () => {});

    await advance(14_000);
    expect(screen.queryByText('Finding your location…')).toBeNull();

    await advance(2_000);
    expect(screen.getByText('Finding your location…')).toBeTruthy();
    expect(screen.getByText(/Pins go where you press/)).toBeTruthy();

    await act(async () => location.moveTo({ ...fix(43, -88), timestamp: clock.value }));
    await advance(1_000);
    expect(screen.queryByText('Finding your location…')).toBeNull();
  });

  it('is not shown when location is off (that has its own card)', async () => {
    const { now, advance } = testClock();
    const location = fakeLocationService({ permission: 'denied' });
    await renderScreen(<HomeScreen />, { location, now });
    await act(async () => {});

    await advance(30_000);

    expect(screen.queryByText('Finding your location…')).toBeNull();
  });
});

describe("Couldn't save", () => {
  it('says so instead of the Saved card, and Try again saves it', async () => {
    const pins = new InMemoryPinRepository();
    pins.save.mockRejectedValueOnce(new Error('disk full'));
    const location = fakeLocationService({ current: fix(43, -88) });
    await renderScreen(<HomeScreen />, { location, pins });
    await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());

    await pickGlass();

    expect(await screen.findByText("Couldn't save that")).toBeTruthy();
    expect(screen.getByText('Glass · nothing was saved')).toBeTruthy();
    expect(screen.queryByText('Saved: Glass')).toBeNull();
    expect(screen.queryByTestId('pin-id-1')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Saved: Glass')).toBeTruthy();
    expect(pins.pins.size).toBe(1);
  });

  it('Dismiss just closes it', async () => {
    const pins = new InMemoryPinRepository();
    pins.save.mockRejectedValueOnce(new Error('disk full'));
    const location = fakeLocationService({ current: fix(43, -88) });
    await renderScreen(<HomeScreen />, { location, pins });
    await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
    await pickGlass();
    await screen.findByText("Couldn't save that");

    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.queryByText("Couldn't save that")).toBeNull();
    expect(pins.pins.size).toBe(0);
  });
});
