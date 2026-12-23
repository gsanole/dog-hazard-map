import { screen, act } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { COMMIT_DISTANCE, type LocationService } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { renderScreen } from '../test-utils/renderScreen';

// Jest's default window is 750 x 1334, so its middle is a safe place to open the ring.
const mid = { x: 375, y: 667 };

const grantedService: LocationService = {
  requestPermission: jest.fn().mockResolvedValue('granted'),
  getLastKnownPosition: jest.fn().mockResolvedValue(null),
  getCurrentPosition: jest.fn().mockResolvedValue({ latitude: 43, longitude: -88, accuracyMeters: 5 }),
};

async function renderHome() {
  await renderScreen(<HomeScreen />, { location: grantedService });
}

type Step = { x: number; y: number };

/**
 * Holds at `start` until the menu opens, moves through `path`,
 * then lets go unless `finish` is false (to look at the menu mid-gesture).
 */
async function holdAndDrag(start: Step, path: Step[], finish = true) {
  const gesture = createGestureController('radial-menu-gesture');
  await act(async () => {
    gesture.begin(start);
    gesture.activate(start);
    for (const p of path) gesture.update(p);
    if (finish) gesture.end(path.at(-1) ?? start);
  });
}

const leftBy = (d: number) => ({ x: mid.x - d, y: mid.y });
const upBy = (d: number) => ({ x: mid.x, y: mid.y - d });
const downBy = (d: number) => ({ x: mid.x, y: mid.y + d });

describe('Radial menu on the home screen', () => {
  it('is hidden until you hold on the map', async () => {
    await renderHome();

    expect(screen.queryByText('Hazard')).toBeNull();
  });

  it('shows the four categories while you hold, with Social marked coming soon', async () => {
    await renderHome();

    await holdAndDrag(mid, [], false);

    expect(screen.getByText('Found')).toBeTruthy();
    expect(screen.getByText('Hazard')).toBeTruthy();
    expect(screen.getByText('Dog behavior')).toBeTruthy();
    expect(screen.getByText('Social')).toBeTruthy();
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });

  it('asks you to slide to the centre when you press at the edge', async () => {
    await renderHome();

    await holdAndDrag({ x: 5, y: mid.y }, [], false);

    expect(screen.getByText(/slide to the centre/i)).toBeTruthy();
  });

  it('shows Hazard options after dragging out to the edge of Hazard', async () => {
    await renderHome();

    await holdAndDrag(mid, [leftBy(COMMIT_DISTANCE + 5)], false);

    expect(screen.getByText('Glass')).toBeTruthy();
    expect(screen.getByText('Chemicals or road salt')).toBeTruthy();
  });

  it('picks Glass: out to Hazard, back to the centre, up to Glass, let go', async () => {
    await renderHome();

    await holdAndDrag(mid, [leftBy(COMMIT_DISTANCE + 5), mid, upBy(110)]);

    expect(screen.getByText(/Hazard.*Glass/)).toBeTruthy();
    expect(screen.queryByText('Chemicals or road salt')).toBeNull();
  });

  it('picks a Dog behavior option from its six slices', async () => {
    await renderHome();

    await holdAndDrag(mid, [downBy(COMMIT_DISTANCE + 5), mid, downBy(110)]);

    expect(screen.getByText(/Dog behavior.*Pulled or lunged/)).toBeTruthy();
  });

  it('picks nothing when you let go near the centre', async () => {
    await renderHome();

    await holdAndDrag(mid, [leftBy(COMMIT_DISTANCE + 5), mid]);

    expect(screen.queryByText(/Hazard.*Glass/)).toBeNull();
    expect(screen.queryByText('Glass')).toBeNull();
  });
});
