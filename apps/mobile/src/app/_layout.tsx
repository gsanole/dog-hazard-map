import { Stack } from 'expo-router';
import { LocationServiceProvider } from '../location/LocationServiceContext';
import { expoLocationService } from '../location/expoLocationService';

export default function RootLayout() {
  return (
    <LocationServiceProvider service={expoLocationService}>
      <Stack screenOptions={{ headerShown: false }} />
    </LocationServiceProvider>
  );
}
