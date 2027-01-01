import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ALERT_DISTANCE_MAX_FT, ALERT_DISTANCE_MIN_FT, ALERT_TYPES, type AlertType, type Settings } from '@dog-hazard-map/core';
import { INK, MUTED_INK } from '../theme/colors';

/** The gear-style button that opens settings. */
export function SettingsButton({ onPress, topInset }: { onPress: () => void; topInset: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      hitSlop={8}
      style={[styles.open, { top: topInset + 12 }]}
    >
      <Text style={styles.openText}>⚙︎</Text>
    </Pressable>
  );
}

/** Alert distance dial and alert type (FR-26). Changes save straight away. */
export function SettingsPanel({
  visible,
  settings,
  soundBlocked,
  onStep,
  onType,
  onClose,
}: {
  visible: boolean;
  settings: Settings;
  soundBlocked: boolean;
  onStep: (direction: 1 | -1) => void;
  onType: (type: AlertType) => void;
  onClose: () => void;
}) {
  const ft = settings.alertDistanceFt;
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title} accessibilityRole="header">
            Settings
          </Text>

          <Text style={styles.label}>Alert distance</Text>
          <View style={styles.dial}>
            <Pressable
              onPress={() => onStep(-1)}
              disabled={ft <= ALERT_DISTANCE_MIN_FT}
              accessibilityRole="button"
              accessibilityLabel="Decrease alert distance"
              style={[styles.step, ft <= ALERT_DISTANCE_MIN_FT && styles.disabled]}
            >
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.value} accessibilityLiveRegion="polite">{`${ft} ft`}</Text>
            <Pressable
              onPress={() => onStep(1)}
              disabled={ft >= ALERT_DISTANCE_MAX_FT}
              accessibilityRole="button"
              accessibilityLabel="Increase alert distance"
              style={[styles.step, ft >= ALERT_DISTANCE_MAX_FT && styles.disabled]}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
          <Text style={styles.help}>Aggressive animals alert from 2x or 3x this as their level rises.</Text>

          <Text style={styles.label}>Alert type</Text>
          <View style={styles.types}>
            {ALERT_TYPES.map((t) => {
              const on = settings.alertType === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => onType(t.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: on }}
                  style={[styles.type, on && styles.typeOn]}
                >
                  <Text style={[styles.typeText, on && styles.typeTextOn]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {soundBlocked && (
            <Text style={styles.warning}>
              Sound is off for this app. To hear alerts, turn on notifications for it in iPhone Settings.
            </Text>
          )}

          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Done" style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  open: {
    // Top left: Expo Go's own developer button sits at the top right while testing.
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  openText: { fontSize: 24, color: INK },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: INK },
  label: { fontSize: 15, fontWeight: '700', color: MUTED_INK, marginTop: 8 },
  dial: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  stepText: { fontSize: 28, fontWeight: '600', color: INK },
  value: { fontSize: 28, fontWeight: '800', color: INK },
  help: { fontSize: 14, color: MUTED_INK },
  types: { flexDirection: 'row', gap: 10 },
  type: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  typeOn: { backgroundColor: INK, borderColor: INK },
  typeText: { fontSize: 16, fontWeight: '600', color: INK },
  typeTextOn: { color: '#FFFFFF' },
  warning: { fontSize: 14, color: '#B45309' },
  done: { marginTop: 12, height: 52, borderRadius: 16, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
