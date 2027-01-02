import { Pressable, StyleSheet, Text, View } from 'react-native';
import { INK, MUTED_INK } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/** The Start/Stop walk button, plus the note that alerts need the app open for now. */
export function WalkButton({
  walking,
  onStart,
  onStop,
  bottomInset,
}: {
  walking: boolean;
  onStart: () => void;
  onStop: () => void;
  bottomInset: number;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.wrap, { bottom: bottomInset + 24 }]} pointerEvents="box-none">
      {walking && <Text style={styles.note}>Walking · keep the app open for alerts</Text>}
      <Pressable
        onPress={walking ? onStop : onStart}
        accessibilityRole="button"
        accessibilityLabel={walking ? 'Stop walk' : 'Start walk'}
        style={[styles.button, walking && styles.stop]}
      >
        <Text style={[styles.text, walking && styles.stopText]}>{walking ? 'Stop walk' : 'Start walk'}</Text>
      </Pressable>
    </View>
  );
}

/** The heads-up at the top of the map. */
export function HeadsUpBanner({ message, topInset }: { message: string; topInset: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.banner, { top: topInset + 12 }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Text style={styles.bannerText}>{message}</Text>
    </View>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  wrap: { position: 'absolute', left: 16, alignItems: 'flex-start', gap: 8 },
  button: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    backgroundColor: t.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  stop: { backgroundColor: t.surface, borderWidth: 2, borderColor: t.ink },
  text: { color: t.onPrimary, fontSize: 17, fontWeight: '700' },
  stopText: { color: t.ink },
  note: {
    fontSize: 13,
    color: t.muted,
    backgroundColor: t.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#B45309',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bannerText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', textAlign: 'center' },
});

/** A notice across the top of the map: GPS lost on a walk, or still finding your location. */
export function SignalBanner({
  title,
  body,
  tone,
  topInset,
}: {
  title: string;
  body: string;
  tone: 'warning' | 'info';
  topInset: number;
}) {
  const signal = useThemedStyles(makeSignal);
  const warning = tone === 'warning';
  return (
    <View
      style={[signal.banner, warning ? signal.warning : signal.info, { top: topInset + 72 }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={[signal.title, warning && signal.light]}>{title}</Text>
      <Text style={[signal.body, warning && signal.light]}>{body}</Text>
    </View>
  );
}

const makeSignal = (t: Palette) =>
  StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 14,
    borderRadius: 18,
    gap: 2,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  warning: { backgroundColor: '#B45309' },
  info: { backgroundColor: t.surface },
  title: { fontSize: 16, fontWeight: '800', color: t.ink },
  body: { fontSize: 14, lineHeight: 20, color: t.muted },
  light: { color: '#FFFFFF' },
});
