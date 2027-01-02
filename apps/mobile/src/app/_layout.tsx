import { useState } from 'react';
import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppServicesProvider } from '../services/AppServices';
import { createRealServices } from '../services/realServices';
import { ThemeProvider } from '../theme/useTheme';

export default function RootLayout() {
  const [services] = useState(createRealServices);
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider>
        <AppServicesProvider services={services}>
          <Stack screenOptions={{ headerShown: false }} />
        </AppServicesProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
