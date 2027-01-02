import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ALERT_DISTANCE_MAX_FT, ALERT_DISTANCE_MIN_FT, ALERT_TYPES, type AlertType, type Settings } from '@dog-hazard-map/core';
import { INK, MUTED_INK } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** The gear-style button that opens settings. */
export function SettingsButton({ onPress, topInset }: { onPress: () => void; topInset: number }) {
  const styles = useThemedStyles(makeStyles);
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
  onDeleteAll,
}: {
  visible: boolean;
  settings: Settings;
  soundBlocked: boolean;
  onStep: (direction: 1 | -1) => void;
  onType: (type: AlertType) => void;
  onClose: () => void;
  /** Deletes everything on the server and the phone. Throws if it couldn't. */
  onDeleteAll: () => Promise<void>;
}) {
  const styles = useThemedStyles(makeStyles);
  const ft = settings.alertDistanceFt;
  const [deleteStep, setDeleteStep] = useState<'idle' | 'confirm' | 'working' | 'done' | 'failed'>('idle');
  const close = () => {
    setDeleteStep('idle');
    onClose();
  };
  const deleteAll = async () => {
    setDeleteStep('working');
    try {
      await onDeleteAll();
      setDeleteStep('done');
    } catch {
      setDeleteStep('failed');
    }
  };
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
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

          <View style={styles.dangerZone}>
            {deleteStep === 'idle' && (
              <Pressable
                onPress={() => setDeleteStep('confirm')}
                accessibilityRole="button"
                accessibilityLabel="Delete my data"
                style={styles.deleteButton}
              >
                <Text style={styles.deleteText}>Delete my data</Text>
              </Pressable>
            )}
            {deleteStep === 'confirm' && (
              <>
                <Text style={styles.confirmText}>
                  This deletes all your pins, dog log and photos, on this phone and on the server. It can't be undone.
                </Text>
                <View style={styles.types}>
                  <Pressable
                    onPress={() => setDeleteStep('idle')}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                    style={styles.type}
                  >
                    <Text style={styles.typeText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={deleteAll}
                    accessibilityRole="button"
                    accessibilityLabel="Delete everything"
                    style={[styles.type, styles.deleteConfirm]}
                  >
                    <Text style={[styles.typeText, styles.deleteConfirmText]}>Delete everything</Text>
                  </Pressable>
                </View>
              </>
            )}
            {deleteStep === 'working' && <ActivityIndicator accessibilityLabel="Deleting" />}
            {deleteStep === 'done' && <Text style={styles.doneNote}>All your data was deleted.</Text>}
            {deleteStep === 'failed' && (
              <Text style={styles.warning}>
                Couldn't delete right now. Nothing was deleted; try again when you have signal.
              </Text>
            )}
          </View>

          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Done" style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  open: {
    // Top left: Expo Go's own developer button sits at the top right while testing.
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: t.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  openText: { fontSize: 24, color: t.ink },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: t.ink },
  label: { fontSize: 15, fontWeight: '700', color: t.muted, marginTop: 8 },
  dial: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: t.ink, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.3 },
  stepText: { fontSize: 28, fontWeight: '600', color: t.ink },
  value: { fontSize: 28, fontWeight: '800', color: t.ink },
  help: { fontSize: 14, color: t.muted },
  types: { flexDirection: 'row', gap: 10 },
  type: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: t.line, alignItems: 'center', justifyContent: 'center' },
  typeOn: { backgroundColor: t.primary, borderColor: t.ink },
  typeText: { fontSize: 16, fontWeight: '600', color: t.ink },
  typeTextOn: { color: t.onPrimary },
  warning: { fontSize: 14, color: t.warningText },
  dangerZone: { marginTop: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: t.line, gap: 10 },
  deleteButton: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: t.dangerLine, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 16, fontWeight: '600', color: t.danger },
  confirmText: { fontSize: 15, lineHeight: 22, color: t.ink },
  deleteConfirm: { backgroundColor: '#B91C1C', borderColor: '#B91C1C' },
  deleteConfirmText: { color: '#FFFFFF' },
  doneNote: { fontSize: 15, fontWeight: '600', color: t.success },
  done: { marginTop: 12, height: 52, borderRadius: 16, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: t.onPrimary, fontSize: 17, fontWeight: '700' },
});
