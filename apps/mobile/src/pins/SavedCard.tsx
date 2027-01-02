import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { QUICK_UNDO_MS, RADIAL_CATEGORIES, expiryLabel, quickUndoRemaining } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';
import { INK, MUTED_INK } from '../theme/colors';
import type { JustSaved } from './usePins';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** The card after saving: what was saved, and a big Undo that counts down 5 seconds. */
export function SavedCard({
  saved,
  onUndo,
  onAddPhoto,
  bottomInset,
}: {
  saved: JustSaved;
  onUndo: () => void;
  onAddPhoto: (source: 'camera' | 'library') => void;
  bottomInset: number;
}) {
  const styles = useThemedStyles(makeStyles);
  const { now } = useServices();
  const [remaining, setRemaining] = useState(() => quickUndoRemaining(saved.savedAt, now()));

  useEffect(() => {
    setRemaining(quickUndoRemaining(saved.savedAt, now()));
    const tick = setInterval(() => setRemaining(quickUndoRemaining(saved.savedAt, now())), 250);
    return () => clearInterval(tick);
  }, [saved, now]);

  const { record } = saved;
  const isPin = record.kind === 'pin';
  const categoryId = isPin ? record.pin.categoryId : 'behavior';
  const optionId = isPin ? record.pin.optionId : record.log.optionId;
  const approximate = isPin ? record.pin.approximate : record.log.approximate;
  const category = RADIAL_CATEGORIES.find((c) => c.id === categoryId);
  const option = category?.options.find((o) => o.id === optionId);

  let title = `${isPin ? 'Saved' : 'Logged'}: ${option?.label ?? optionId}`;
  if (saved.effect === 'raised') title = `Reported again: level ${saved.affected?.aggressionLevel}`;
  if (saved.effect === 'already-today') title = 'Already reported today';
  const lasts = isPin ? expiryLabel(record.pin.categoryId, record.pin.optionId) : null;
  const affectedLabel = saved.affected
    ? RADIAL_CATEGORIES.find((c) => c.id === saved.affected?.categoryId)?.options.find((o) => o.id === saved.affected?.optionId)?.label
    : null;
  const details = [
    category?.label,
    lasts ? `expires in ${lasts}` : null,
    isPin ? null : 'private to you',
    saved.effect === 'refreshed' ? `refreshed ${affectedLabel} nearby` : null,
    saved.effect === 'revived' ? `brought back ${affectedLabel} nearby` : null,
    saved.effect === 'already-today' ? 'one report per day counts; kept in your dog log' : null,
    approximate ? 'approximate spot' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // While the camera is open the countdown waits, so Undo is still there after.
  const shownRemaining = saved.takingPhoto ? QUICK_UNDO_MS : remaining;
  const seconds = Math.max(1, Math.ceil(shownRemaining / 1000));

  return (
    <View style={[styles.card, { bottom: bottomInset + 24 }]} accessibilityLiveRegion="polite">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.details}>{details}</Text>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={`Undo, ${seconds} seconds left`}
        style={styles.undo}
      >
        <Text style={styles.undoText}>Undo · {seconds} s</Text>
        <View style={[styles.bar, { width: `${(shownRemaining / QUICK_UNDO_MS) * 100}%` }]} />
      </Pressable>
      {isPin && saved.effect !== 'already-today' && saved.photoAdded && <Text style={styles.photoAdded}>Photo added</Text>}
      {isPin && saved.effect !== 'already-today' && !saved.photoAdded && (
        <View style={styles.photoRow}>
          <Pressable
            onPress={() => {
              onAddPhoto('camera');
            }}
            disabled={saved.takingPhoto}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={styles.photoButton}
          >
            <Text style={styles.photoText}>Take photo</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              onAddPhoto('library');
            }}
            disabled={saved.takingPhoto}
            accessibilityRole="button"
            accessibilityLabel="Choose photo"
            style={styles.photoButton}
          >
            <Text style={styles.photoText}>Choose photo</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 16,
    borderRadius: 20,
    backgroundColor: t.surface,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    gap: 4,
  },
  title: { fontSize: 17, fontWeight: '700', color: t.ink },
  details: { fontSize: 13, color: t.muted, marginBottom: 10 },
  undo: {
    height: 60,
    borderRadius: 16,
    backgroundColor: t.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  undoText: { color: t.onPrimary, fontSize: 18, fontWeight: '700' },
  photoRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  photoButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: t.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoText: { color: t.ink, fontSize: 16, fontWeight: '600' },
  photoAdded: { marginTop: 10, textAlign: 'center', fontSize: 15, fontWeight: '600', color: t.success },
  bar: { position: 'absolute', left: 0, bottom: 0, height: 5, backgroundColor: '#A78BFA' },
});
