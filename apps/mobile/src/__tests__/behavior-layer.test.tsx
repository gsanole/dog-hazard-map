import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { BehaviorLog, Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import {
  InMemoryBehaviorLogRepository,
  InMemoryPinRepository,
  TEST_NOW,
  fakeLocationService,
  fix,
} from '../test-utils/fakes';
import { pickAggressive, pickSniffedHard } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

const DAY = 24 * 60 * 60 * 1000;

const log = (id: string, optionId: string, ageDays: number): BehaviorLog => ({
  id,
  optionId,
  latitude: 43.001,
  longitude: -88.001,
  accuracyMeters: 5,
  approximate: false,
  createdAt: TEST_NOW - ageDays * DAY,
  updatedAt: TEST_NOW - ageDays * DAY,
  deleted: false,
});

async function renderWithLogs(logs: BehaviorLog[], extra: Parameters<typeof renderScreen>[1] = {}) {
  const behaviorLogs = new InMemoryBehaviorLogRepository(logs);
  const location = fakeLocationService({ current: fix(43, -88) });
  await renderScreen(<HomeScreen />, { behaviorLogs, location, ...extra });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return { behaviorLogs };
}

const showLayer = () => fireEvent.press(screen.getByRole('button', { name: 'Show dog log' }));

describe('Dog behavior layer', () => {
  it('is hidden by default', async () => {
    await renderWithLogs([log('a', 'rolled', 1)]);

    expect(screen.queryByTestId('log-a')).toBeNull();
  });

  it('one tap shows your logs on the map, and another hides them', async () => {
    await renderWithLogs([log('a', 'rolled', 1), log('b', 'sniffed-hard', 40)]);

    await showLayer();
    expect(await screen.findByTestId('log-a')).toBeTruthy();
    expect(screen.getByTestId('log-b')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Hide dog log' }));
    expect(screen.queryByTestId('log-a')).toBeNull();
  });

  it('filters by date range', async () => {
    await renderWithLogs([log('recent', 'rolled', 2), log('older', 'rolled', 20), log('ancient', 'rolled', 90)]);
    await showLayer();
    await screen.findByTestId('log-ancient');

    await fireEvent.press(screen.getByRole('button', { name: '7 days' }));
    expect(screen.getByTestId('log-recent')).toBeTruthy();
    expect(screen.queryByTestId('log-older')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: '30 days' }));
    expect(screen.getByTestId('log-older')).toBeTruthy();
    expect(screen.queryByTestId('log-ancient')).toBeNull();
  });

  it('filters by behavior: pick types to show just those', async () => {
    await renderWithLogs([log('r', 'rolled', 1), log('s', 'sniffed-hard', 1)]);
    await showLayer();
    await screen.findByTestId('log-r');

    await fireEvent.press(screen.getByRole('button', { name: 'Rolled in something' }));
    expect(screen.getByTestId('log-r')).toBeTruthy();
    expect(screen.queryByTestId('log-s')).toBeNull();

    // Tapping it again goes back to showing every type.
    await fireEvent.press(screen.getByRole('button', { name: 'Rolled in something' }));
    expect(screen.getByTestId('log-s')).toBeTruthy();
  });

  it('shows every behavior type at once, with short names on the chips', async () => {
    await renderWithLogs([]);
    await showLayer();

    for (const short of ['Ate/chewed', 'Sniffed', 'Rolled', 'Pulled', 'Reacted', 'Business', 'Aggressive']) {
      expect(screen.getByText(short)).toBeTruthy();
    }
  });

  it('shows a behavior right after you log it', async () => {
    await renderWithLogs([]);
    await showLayer();

    await pickSniffedHard();

    expect(await screen.findByTestId('log-id-1')).toBeTruthy();
  });

  it('keeps an extra same-day aggression report in the dog log', async () => {
    const dog: Pin = {
      id: 'dog-1',
      categoryId: 'hazard',
      optionId: 'aggressive-animal',
      latitude: 43,
      longitude: -88,
      accuracyMeters: 5,
      approximate: false,
      createdAt: TEST_NOW - 60_000,
      updatedAt: TEST_NOW - 60_000,
      expiresAt: null,
      state: 'live',
      ghostStrength: null,
      lastGhostPassAt: null,
      aggressionLevel: 2,
      lastReportAt: TEST_NOW - 60_000,
      aggressionDecayFrom: TEST_NOW - 60_000,
      photoPath: null,
      deleted: false,
    };
    const { behaviorLogs } = await renderWithLogs([], { pins: new InMemoryPinRepository([dog]) });
    await screen.findByTestId('pin-dog-1');

    await pickAggressive();

    expect(await screen.findByText('Already reported today')).toBeTruthy();
    expect(screen.getByText(/kept in your dog log/)).toBeTruthy();
    await waitFor(() => expect(behaviorLogs.logs.get('id-1')).toMatchObject({ optionId: 'aggressive-animal' }));

    await fireEvent.press(screen.getByRole('button', { name: /undo/i }));
    await waitFor(() => expect(behaviorLogs.erase).toHaveBeenCalledWith('id-1', TEST_NOW));
  });
});
