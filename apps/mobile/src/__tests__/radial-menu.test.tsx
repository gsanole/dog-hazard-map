import { screen } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { renderScreen } from '../test-utils/renderScreen';
import { OPEN, PICK, downBy, holdAndDrag, leftBy, mid, upBy } from '../test-utils/gestures';

describe('Radial menu on the home screen', () => {
  it('is hidden until you hold on the map', async () => {
    await renderScreen(<HomeScreen />);

    expect(screen.queryByText('Hazard')).toBeNull();
  });

  it('shows the four categories while you hold, with Social marked coming soon', async () => {
    await renderScreen(<HomeScreen />);

    await holdAndDrag(mid, [], false);

    expect(screen.getByText('Found')).toBeTruthy();
    expect(screen.getByText('Hazard')).toBeTruthy();
    expect(screen.getByText('Dog behavior')).toBeTruthy();
    expect(screen.getByText('Social')).toBeTruthy();
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });

  it('asks you to slide to the centre when you press at the edge', async () => {
    await renderScreen(<HomeScreen />);

    await holdAndDrag({ x: 5, y: mid.y }, [], false);

    expect(screen.getByText(/slide to the centre/i)).toBeTruthy();
  });

  it('shows Hazard options after dragging out to the edge of Hazard', async () => {
    await renderScreen(<HomeScreen />);

    await holdAndDrag(mid, [leftBy(OPEN)], false);

    expect(screen.getByText('Glass')).toBeTruthy();
    expect(screen.getByText('Chemicals or road salt')).toBeTruthy();
  });

  it('picks Glass: out to Hazard, back to the centre, up to Glass, let go', async () => {
    await renderScreen(<HomeScreen />);

    await holdAndDrag(mid, [leftBy(OPEN), mid, upBy(PICK)]);

    expect(await screen.findByText('Saved: Glass')).toBeTruthy();
    expect(screen.queryByText('Chemicals or road salt')).toBeNull();
  });

  it('picks a Dog behavior option from its six slices', async () => {
    await renderScreen(<HomeScreen />);

    await holdAndDrag(mid, [downBy(OPEN), mid, downBy(PICK)]);

    expect(await screen.findByText('Logged: Pulled or lunged')).toBeTruthy();
  });

  it('picks nothing when you let go near the centre', async () => {
    const { services } = await renderScreen(<HomeScreen />);

    await holdAndDrag(mid, [leftBy(OPEN), mid]);

    expect(screen.queryByText(/Saved:/)).toBeNull();
    expect(services.pins.save).not.toHaveBeenCalled();
  });
});
