import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { render } from '@testing-library/react-native';
import type { LocationService } from '@dog-hazard-map/core';
import { LocationServiceProvider } from '../location/LocationServiceContext';

/** Renders a screen inside the same providers the app's root layout uses. */
export async function renderScreen(ui: ReactElement, { location }: { location: LocationService }) {
  return render(
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      <LocationServiceProvider service={location}>{ui}</LocationServiceProvider>
    </GestureHandlerRootView>,
  );
}
