import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { pinFacts, type Pin } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';
import { INK, MUTED_INK, pinColor } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

type PhotoSource = { uri: string; headers?: Record<string, string> };

/** What you see when you tap a pin: what it is, its dates, its photo, and what you can do with it. */
export function PinSheet({
  pin,
  dialFt,
  bottomInset,
  onClose,
  onClear,
  onMove,
  onReportAgain,
  onAddPhoto,
  onRemovePhoto,
}: {
  pin: Pin;
  dialFt: number;
  bottomInset: number;
  onClose: () => void;
  onClear: () => void;
  onMove: () => void;
  onReportAgain: () => Promise<'raised' | 'already-today'>;
  onAddPhoto: (source: 'camera' | 'library') => Promise<boolean>;
  onRemovePhoto: () => Promise<void>;
}) {
  const styles = useThemedStyles(makeStyles);
  const t = useTheme();
  const { now, photoSource } = useServices();
  const facts = pinFacts(pin, now(), dialFt);
  const [photo, setPhoto] = useState<PhotoSource | null>(null);
  const [photoAdded, setPhotoAdded] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const isGhost = pin.state === 'ghost';
  const isAggressive = pin.aggressionLevel !== null && !isGhost;

  useEffect(() => {
    let cancelled = false;
    setPhoto(null);
    setNote(null);
    setPhotoAdded(false);
    photoSource(pin).then((source) => {
      if (!cancelled) setPhoto(source);
    });
    return () => {
      cancelled = true;
    };
  }, [pin.id, pin.photoPath, photoSource]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhoto = async (source: 'camera' | 'library') => {
    if (await onAddPhoto(source)) setPhotoAdded(true);
  };
  const reportAgain = async () => {
    const result = await onReportAgain();
    setNote(result === 'already-today' ? 'Already reported today' : null);
  };

  return (
    <View style={[styles.sheet, { paddingBottom: bottomInset + 24 }]}>
      <View style={styles.grip} />
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: pinColor(pin, t), opacity: isGhost ? 0.4 : 1 }]}>
          {isAggressive && <Text style={styles.badgeText}>{pin.aggressionLevel}</Text>}
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">
            {facts.title}
          </Text>
          <Text style={styles.subtitle}>{facts.subtitle}</Text>
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>

      <View style={styles.facts}>
        {facts.rows.map(([label, value]) => (
          <View key={label} style={styles.factRow}>
            <Text style={styles.factLabel}>{label}</Text>
            <Text style={styles.factValue}>{value}</Text>
          </View>
        ))}
      </View>
      {facts.note && <Text style={styles.note}>{facts.note}</Text>}
      {note && <Text style={styles.warn}>{note}</Text>}

      {photo && (
        <>
          <Image testID="pin-photo" source={photo} style={styles.photo} accessibilityLabel={`Photo of ${facts.title}`} />
          <View style={styles.row}>
            <Button
              label="Remove photo"
              onPress={async () => {
                await onRemovePhoto();
                setPhoto(null);
                setPhotoAdded(false);
              }}
              danger
            />
          </View>
        </>
      )}
      {!photo && photoAdded && <Text style={styles.added}>Photo added</Text>}
      {!photo && !photoAdded && (
        <View style={styles.row}>
          <Button label="Take photo" onPress={() => addPhoto('camera')} />
          <Button label="Choose photo" onPress={() => addPhoto('library')} />
        </View>
      )}

      <View style={styles.row}>
        {isAggressive && <Button label="Report again" onPress={reportAgain} />}
        {!isGhost && <Button label="Move" onPress={onMove} />}
        {!isAggressive && <Button label={isGhost ? 'Remove' : 'Clear pin'} onPress={onClear} danger />}
      </View>
      {isAggressive && (
        <View style={styles.row}>
          <Button label="Clear pin" onPress={onClear} danger />
        </View>
      )}
    </View>
  );
}

/** Move mode: the pin stays in the middle while the map moves under it. */
export function MoveBar({
  label,
  bottomInset,
  topInset,
  onCancel,
  onPlace,
  hint = 'Drag the map to line up the pin',
  title = `Moving: ${label}`,
  placeLabel = 'Put it here',
}: {
  label: string;
  bottomInset: number;
  topInset: number;
  onCancel: () => void;
  onPlace: () => void;
  /** The same screen also picks a spot for Log here; these change its words. */
  hint?: string;
  title?: string;
  placeLabel?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      <View style={[styles.moveHint, { top: topInset + 16 }]} pointerEvents="none">
        <Text style={styles.moveHintText}>{hint}</Text>
      </View>
      <View style={styles.crosshair} pointerEvents="none">
        <View style={styles.crossPin} />
        <View style={styles.crossStem} />
      </View>
      <View style={[styles.sheet, { paddingBottom: bottomInset + 24 }]}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>The pin stays in the centre while the map moves under it.</Text>
        <View style={styles.row}>
          <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" style={[styles.button, styles.cancel]}>
            <Text style={styles.buttonText}>Cancel</Text>
          </Pressable>
          <Pressable onPress={onPlace} accessibilityRole="button" accessibilityLabel={placeLabel} style={[styles.button, styles.primary]}>
            <Text style={[styles.buttonText, styles.primaryText]}>{placeLabel}</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

/** Replaces the Saved card when a save fails. */
export function SaveFailedCard({
  label,
  bottomInset,
  onDismiss,
  onRetry,
}: {
  label: string;
  bottomInset: number;
  onDismiss: () => void;
  onRetry: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.sheet, { paddingBottom: bottomInset + 24 }]} accessibilityRole="alert">
      <View style={styles.header}>
        <View style={[styles.badge, styles.errorBadge]}>
          <Text style={styles.errorMark}>!</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Couldn&apos;t save that</Text>
          <Text style={styles.subtitle}>{`${label} · nothing was saved`}</Text>
        </View>
      </View>
      <Text style={styles.note}>Something went wrong on this phone. Your other pins are fine.</Text>
      <View style={styles.row}>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" style={[styles.button, styles.cancel]}>
          <Text style={styles.buttonText}>Dismiss</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onRetry();
          }}
          accessibilityRole="button"
          accessibilityLabel="Try again"
          style={[styles.button, styles.primary]}
        >
          <Text style={[styles.buttonText, styles.primaryText]}>Try again</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Shown when there are no pins at all. */
export function EmptyMapCard({ topInset }: { topInset: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.empty, { top: topInset + 80 }]} pointerEvents="none">
      <Text style={styles.emptyTitle}>No pins yet</Text>
      <Text style={styles.emptyBody}>Found something on your walk? Press and hold on the map where it is.</Text>
    </View>
  );
}

function Button({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.button, danger && styles.danger]}
    >
      <Text style={[styles.buttonText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: t.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 8,
  },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: t.line },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  errorBadge: { backgroundColor: t.dangerBg },
  errorMark: { color: t.danger, fontWeight: '900', fontSize: 20 },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: t.ink },
  subtitle: { fontSize: 14, color: t.muted },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.raised, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, fontWeight: '700', color: t.ink },
  facts: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: t.raised },
  factRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  factLabel: { fontSize: 15, color: t.muted },
  factValue: { fontSize: 15, fontWeight: '600', color: t.ink, textAlign: 'right', flexShrink: 1 },
  note: { fontSize: 14, lineHeight: 20, color: t.muted },
  warn: { fontSize: 14, fontWeight: '600', color: t.warningText },
  photo: { height: 160, borderRadius: 14, backgroundColor: t.raised },
  added: { fontSize: 15, fontWeight: '600', color: t.success, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  button: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: t.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '600', color: t.ink },
  danger: { borderColor: t.dangerLine },
  dangerText: { color: t.danger },
  cancel: { flex: 0, width: 110 },
  primary: { backgroundColor: t.primary, borderColor: t.ink },
  primaryText: { color: t.onPrimary, fontSize: 17, fontWeight: '700' },
  moveHint: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  moveHintText: {
    backgroundColor: t.primary,
    color: t.onPrimary,
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },
  crosshair: { position: 'absolute', left: '50%', top: '50%', marginLeft: -18, marginTop: -64, alignItems: 'center' },
  crossPin: { width: 36, height: 36, borderRadius: 18, backgroundColor: t.category.hazard, borderWidth: 4, borderColor: t.pinOutline },
  crossStem: { width: 3, height: 28, backgroundColor: t.primary, borderRadius: 2 },
  empty: {
    position: 'absolute',
    left: 24,
    right: 24,
    padding: 20,
    borderRadius: 20,
    backgroundColor: t.surface,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  emptyTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: t.ink },
  emptyBody: { fontSize: 15, lineHeight: 22, color: t.body, textAlign: 'center' },
});
