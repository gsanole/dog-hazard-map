import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BEHAVIOR_TYPES, LOG_RANGES, type LogFilter, type LogRange } from '@dog-hazard-map/core';
import { INK } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** The round button that shows or hides the dog log. */
export function DogLogButton({ shown, onPress, bottomInset }: { shown: boolean; onPress: () => void; bottomInset: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={shown ? 'Hide dog log' : 'Show dog log'}
      style={[styles.layerButton, shown && styles.layerButtonOn, { bottom: bottomInset + 24 }]}
    >
      <Text style={[styles.layerText, shown && styles.layerTextOn]}>Dog log</Text>
    </Pressable>
  );
}

/** Date and behavior filters, shown while the layer is on. */
export function DogLogFilters({
  filter,
  onRange,
  onType,
  topInset,
}: {
  filter: LogFilter;
  onRange: (range: LogRange) => void;
  onType: (type: string) => void;
  topInset: number;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.bar, { top: topInset + 64 }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {LOG_RANGES.map((r) => (
          <Chip key={r.id} label={r.label} on={filter.range === r.id} onPress={() => onRange(r.id)} />
        ))}
      </ScrollView>
      {/* Wraps onto a second line rather than scrolling, so every type is in view. */}
      <View style={[styles.row, styles.wrap]}>
        {BEHAVIOR_TYPES.map((t) => (
          <Chip
            key={t.id}
            label={t.short}
            spoken={t.label}
            on={filter.types?.includes(t.id) ?? false}
            onPress={() => onType(t.id)}
          />
        ))}
      </View>
    </View>
  );
}

function Chip({
  label,
  spoken = label,
  on,
  onPress,
}: {
  label: string;
  /** What VoiceOver reads, when the chip shows a shorter name. */
  spoken?: string;
  on: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: on }}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}


const makeStyles = (t: Palette) =>
  StyleSheet.create({
  layerButton: {
    position: 'absolute',
    right: 16,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 26,
    backgroundColor: t.surface,
    borderWidth: 2,
    borderColor: t.category.behavior,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  layerButtonOn: { backgroundColor: t.category.behavior },
  layerText: { color: t.category.behavior, fontSize: 16, fontWeight: '700' },
  layerTextOn: { color: '#FFFFFF' },
  bar: { position: 'absolute', left: 0, right: 0, gap: 8 },
  row: { paddingHorizontal: 16, gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: t.surface,
    borderWidth: 1.5,
    borderColor: t.line,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: t.primary, borderColor: t.ink },
  chipText: { fontSize: 14, fontWeight: '600', color: t.ink },
  chipTextOn: { color: t.onPrimary },
});
