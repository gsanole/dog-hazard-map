import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { QUICK_UNDO_MS, RADIAL_CATEGORIES, expiryLabel, quickUndoRemaining } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';
import { INK, MUTED_INK } from '../theme/colors';
import type { JustSaved } from './usePins';

/** The card after saving: what was saved, and a big Undo that counts down 5 seconds. */
export function SavedCard({
  saved,
  onUndo,
  bottomInset,
}: {
  saved: JustSaved;
  onUndo: () => void;
  bottomInset: number;
}) {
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

  const title = `${isPin ? 'Saved' : 'Logged'}: ${option?.label ?? optionId}`;
  const lasts = isPin ? expiryLabel(record.pin.categoryId, record.pin.optionId) : null;
  const details = [
    category?.label,
    lasts ? `expires in ${lasts}` : null,
    isPin ? null : 'private to you',
    approximate ? 'approximate spot' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const seconds = Math.max(1, Math.ceil(remaining / 1000));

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
        <View style={[styles.bar, { width: `${(remaining / QUICK_UNDO_MS) * 100}%` }]} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    gap: 4,
  },
  title: { fontSize: 17, fontWeight: '700', color: INK },
  details: { fontSize: 13, color: MUTED_INK, marginBottom: 10 },
  undo: {
    height: 60,
    borderRadius: 16,
    backgroundColor: INK,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  undoText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  bar: { position: 'absolute', left: 0, bottom: 0, height: 5, backgroundColor: '#A78BFA' },
});
