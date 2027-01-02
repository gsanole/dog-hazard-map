import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LOG_SHEET_CATEGORIES, type CategoryId, type RadialPick } from '@dog-hazard-map/core';
import { CATEGORY_COLORS, INK, MUTED_INK } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** The round button that opens Log here. */
export function LogHereButton({ onPress, bottomInset }: { onPress: () => void; bottomInset: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.logWrap, { bottom: bottomInset + 16 }]} pointerEvents="box-none">
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Log here"
        accessibilityHint="Log what you found without the press-and-hold menu."
        style={styles.logButton}
      >
        <Text style={styles.logPlus}>+</Text>
      </Pressable>
    </View>
  );
}

/**
 * Log here: the no-gesture way to log. Pick a category, then tap an option to
 * save it. Works with one tap and with VoiceOver.
 */
export function LogSheet({
  bottomInset,
  spotChosen,
  onChangeWhere,
  onPick,
  onClose,
}: {
  bottomInset: number;
  /** true once a spot was picked on the map; otherwise it logs at your location. */
  spotChosen: boolean;
  onChangeWhere: () => void;
  onPick: (pick: RadialPick) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
  const category = LOG_SHEET_CATEGORIES.find((c) => c.id === categoryId) ?? null;

  return (
    <View style={styles.backdrop}>
      <View style={[styles.sheet, { paddingBottom: bottomInset + 24 }]}>
        <View style={styles.grip} />
        <View style={styles.header}>
          {category && (
            <Pressable onPress={() => setCategoryId(null)} accessibilityRole="button" accessibilityLabel="Back" style={styles.round}>
              <Text style={styles.roundText}>‹</Text>
            </Pressable>
          )}
          <Text style={styles.title} accessibilityRole="header">
            {category ? category.label : 'What did you find?'}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.round}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <View style={styles.where}>
          <View style={styles.whereLeft}>
            <View style={[styles.whereDot, spotChosen && styles.whereDotChosen]} />
            <Text style={styles.whereText}>{spotChosen ? 'At the spot you chose' : 'At your location'}</Text>
          </View>
          <Pressable onPress={onChangeWhere} accessibilityRole="button" accessibilityLabel="Change where" hitSlop={8}>
            <Text style={styles.change}>Change</Text>
          </Pressable>
        </View>

        {!category &&
          LOG_SHEET_CATEGORIES.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCategoryId(c.id)}
              disabled={!c.enabled}
              accessibilityRole="button"
              accessibilityLabel={c.label}
              accessibilityHint={c.hint}
              accessibilityState={{ disabled: !c.enabled }}
              style={[styles.category, !c.enabled && styles.disabled]}
            >
              <View style={[styles.categoryDot, { backgroundColor: c.enabled ? t.category[c.id] : t.faint }]} />
              <View style={styles.categoryText}>
                <Text style={styles.categoryLabel}>{c.label}</Text>
                <Text style={styles.categoryHint}>{c.hint}</Text>
              </View>
              {c.enabled && <Text style={styles.chevron}>›</Text>}
            </Pressable>
          ))}

        {category && (
          <>
            <View style={styles.options}>
              {category.options.map((o, i) => (
                <Pressable
                  key={o.id}
                  onPress={() => onPick({ categoryId: category.id, optionId: o.id })}
                  accessibilityRole="button"
                  accessibilityLabel={o.label}
                  style={[styles.option, i > 0 && styles.optionDivider]}
                >
                  <View style={[styles.optionDot, { backgroundColor: t.category[category.id] }]} />
                  <Text style={styles.optionLabel}>{o.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.footnote}>Tap one to save it. You get 5 seconds to undo.</Text>
          </>
        )}
      </View>
    </View>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  logWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  logButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F59E0B',
    borderWidth: 4,
    borderColor: t.pinOutline,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  logPlus: { fontSize: 34, lineHeight: 38, fontWeight: '700', color: t.ink },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.3)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: t.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
  },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: t.line },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '800', color: t.ink },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.raised, alignItems: 'center', justifyContent: 'center' },
  roundText: { fontSize: 28, lineHeight: 30, fontWeight: '600', color: t.ink },
  closeText: { fontSize: 16, fontWeight: '700', color: t.ink },
  where: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: t.raised,
  },
  whereLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whereDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: t.link },
  whereDotChosen: { backgroundColor: '#F59E0B' },
  whereText: { fontSize: 15, fontWeight: '600', color: t.ink },
  change: { fontSize: 15, fontWeight: '700', color: t.link },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: t.line,
  },
  disabled: { opacity: 0.45 },
  categoryDot: { width: 40, height: 40, borderRadius: 20 },
  categoryText: { flex: 1, gap: 2 },
  categoryLabel: { fontSize: 17, fontWeight: '700', color: t.ink },
  categoryHint: { fontSize: 14, color: t.muted },
  chevron: { fontSize: 24, color: t.faint },
  options: { borderWidth: 1.5, borderColor: t.line, borderRadius: 16, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 14 },
  optionDivider: { borderTopWidth: 1, borderTopColor: t.line },
  optionDot: { width: 14, height: 14, borderRadius: 7 },
  optionLabel: { flex: 1, fontSize: 17, fontWeight: '600', color: t.ink },
  footnote: { fontSize: 14, lineHeight: 20, color: t.muted, textAlign: 'center' },
});
