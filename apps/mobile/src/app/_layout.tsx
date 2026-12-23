import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LocationServiceProvider } from '../location/LocationServiceContext';
import { expoLocationService } from '../location/expoLocationService';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <LocationServiceProvider service={expoLocationService}>
        <Stack screenOptions={{ headerShown: false }} />
      </LocationServiceProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
