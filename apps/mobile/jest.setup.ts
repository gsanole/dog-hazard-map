// react-native-maps draws a native map, which doesn't exist in Jest.
// Replace it with a plain View that keeps the props, so tests can
// check what the screen asked the map to do.
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = (props: Record<string, unknown>) => React.createElement(View, props);
  return { __esModule: true, default: MapView };
});

// Safe-area insets come from the device. Use the library's own test mock.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
