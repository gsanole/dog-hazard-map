// react-native-maps draws a native map, which doesn't exist in Jest.
// Replace it with plain Views that keep their props, so tests can check
// what the screen asked the map to do. coordinateForPoint always answers
// 40.5, -80.5 so tests know where a press lands.
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({
      coordinateForPoint: jest.fn(async () => ({ latitude: 40.5, longitude: -80.5 })),
    }));
    return React.createElement(View, props);
  });
  const Marker = (props: Record<string, unknown>) => React.createElement(View, props);
  return { __esModule: true, default: MapView, Marker };
});

// Safe-area insets come from the device. Use the library's own test mock.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
