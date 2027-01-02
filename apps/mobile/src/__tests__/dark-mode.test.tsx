import { StyleSheet } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { renderScreen } from '../test-utils/renderScreen';
import { DARK, LIGHT } from '../theme/palette';

// Pretend the iPhone is set to dark (or light) mode.
let mockScheme: 'light' | 'dark' = 'dark';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

const backgroundOf = (text: string) => {
  let node = screen.getByText(text).parent;
  while (node) {
    const bg = StyleSheet.flatten(node.props.style)?.backgroundColor;
    if (bg) return bg;
    node = node.parent;
  }
  return undefined;
};

describe('Dark mode (follows the iPhone setting)', () => {
  it('draws cards dark and tells the map to go dark when the iPhone is in dark mode', async () => {
    mockScheme = 'dark';
    await renderScreen(<HomeScreen />);
    await screen.findByText('No pins yet');
    expect(backgroundOf('No pins yet')).toBe(DARK.surface);
    expect(StyleSheet.flatten(screen.getByText('No pins yet').props.style).color).toBe(DARK.ink);
    await waitFor(() => expect(screen.getByLabelText('Map').props.userInterfaceStyle).toBe('dark'));
  });

  it('stays light when the iPhone is in light mode', async () => {
    mockScheme = 'light';
    await renderScreen(<HomeScreen />);
    await screen.findByText('No pins yet');
    expect(backgroundOf('No pins yet')).toBe(LIGHT.surface);
    expect(screen.getByLabelText('Map').props.userInterfaceStyle).toBe('light');
  });
});
