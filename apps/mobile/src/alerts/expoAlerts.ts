import { Vibration } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { AlertOutput } from '../services/AppServices';

// With the app open, show the banner and play the sound instead of hiding the notification.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: false,
  }),
});

/** Vibrates, plays a sound, or both (AC-A10). Sound goes through a local notification. */
export const expoAlerts: AlertOutput = {
  fire(message, type) {
    if (type === 'vibration' || type === 'both') Vibration.vibrate([0, 400, 150, 400]);
    if (type === 'sound' || type === 'both') {
      Notifications.scheduleNotificationAsync({
        content: { title: 'Dog Hazard Map', body: message, sound: true },
        trigger: null,
      }).catch(() => {});
    }
  },

  async allowSound() {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync({ ios: { allowSound: true, allowAlert: true } });
    return asked.granted;
  },
};
