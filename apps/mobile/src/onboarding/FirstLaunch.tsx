import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { nextOnboardingStep, type OnboardingStep } from '@dog-hazard-map/core';
import { INK, MUTED_INK } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

/**
 * The first-launch flow: welcome, three lessons on hold → slide → pick, then
 * why the app wants location. Drawn over the map; see the "First launch" row
 * on the design canvas.
 */
export function FirstLaunch({ onFinish }: { onFinish: (locationLater: boolean) => void }) {
  const styles = useThemedStyles(makeStyles);
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const insets = useSafeAreaInsets();
  const go = (action: 'next' | 'skip') => {
    const next = nextOnboardingStep(step, action);
    if (next) setStep(next);
  };

  return (
    <View style={[StyleSheet.absoluteFill, step === 'welcome' ? styles.welcomeBg : styles.dim]}>
      {step === 'welcome' && <Welcome onStart={() => go('next')} insets={insets} />}
      {step === 'hold' && (
        <Lesson
          index={0}
          title="Press and hold anywhere"
          body="Put your thumb down on the map and keep it there. The menu opens in about a third of a second, right under your thumb."
          primary="Next"
          onNext={() => go('next')}
          onSkip={() => go('skip')}
          picture={<HoldPicture />}
          hint="Keep holding…"
        />
      )}
      {step === 'drag' && (
        <Lesson
          index={1}
          title="Slide out to a category"
          body="Without lifting, slide toward Found, Behavior or Hazard. The wedge fills as you near the outer edge. Reach the edge and it opens."
          primary="Next"
          onNext={() => go('next')}
          onSkip={() => go('skip')}
          picture={<DragPicture />}
          hint="Almost at the edge: it opens there"
        />
      )}
      {step === 'pick' && (
        <Lesson
          index={2}
          title="Back to the middle, then pick"
          body="Slide back to the centre first, then out to what you found. Let go to save it. You get 5 seconds to undo, and the phone taps to confirm."
          primary="Try it on the map"
          onNext={() => go('next')}
          onSkip={() => go('skip')}
          picture={<PickPicture />}
          hint="Let go here to save Glass"
        />
      )}
      {step === 'location' && <LocationAsk onContinue={() => onFinish(false)} onLater={() => onFinish(true)} />}
    </View>
  );
}

function Welcome({ onStart, insets }: { onStart: () => void; insets: { top: number; bottom: number } }) {
  const styles = useThemedStyles(makeStyles);
  const kinds: [string, string][] = [
    ['#7C3AED', 'Hazards like glass and chemicals'],
    ['#DC2626', 'Aggressive animals, with a warning level'],
    ['#16A34A', 'A private log of what your dog did'],
  ];
  return (
    <View style={[styles.welcome, { paddingTop: insets.top + 96, paddingBottom: insets.bottom + 32 }]}>
      <View style={styles.welcomeTop}>
        <AppIcon />
        <Text style={styles.welcomeTitle} accessibilityRole="header">
          Dog Hazard Map
        </Text>
        <Text style={styles.welcomeLine}>Mark what you find on walks. Get a heads-up before you reach it next time.</Text>
      </View>
      <View style={styles.kinds}>
        {kinds.map(([color, label]) => (
          <View key={label} style={styles.kind}>
            <View style={[styles.kindDot, { backgroundColor: color }]} />
            <Text style={styles.kindText}>{label}</Text>
          </View>
        ))}
      </View>
      <PrimaryButton label="Get started" onPress={onStart} />
    </View>
  );
}

function Lesson({
  index,
  title,
  body,
  primary,
  onNext,
  onSkip,
  picture,
  hint,
}: {
  index: number;
  title: string;
  body: string;
  primary: string;
  onNext: () => void;
  onSkip: () => void;
  picture: React.ReactNode;
  hint: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[styles.hint, { top: insets.top + 24 }]}>
        <Text style={styles.hintText}>{hint}</Text>
      </View>
      <View style={[styles.picture, { top: insets.top + 80 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {picture}
      </View>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.stepRow}>
          <View style={styles.dots}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
          <Text style={styles.stepText}>{`Step ${index + 1} of 3`}</Text>
        </View>
        <Text style={styles.sheetTitle} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.sheetBody}>{body}</Text>
        <View style={styles.buttons}>
          <Pressable onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip" style={styles.skip}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
          <View style={styles.flex}>
            <PrimaryButton label={primary} onPress={onNext} />
          </View>
        </View>
      </View>
    </View>
  );
}

function LocationAsk({ onContinue, onLater }: { onContinue: () => void; onLater: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const reasons = [
    "Pins go exactly where you're standing.",
    'On a walk, the app warns you before you reach a pin.',
    'Your location is never shown to anyone else.',
  ];
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[styles.picture, { top: insets.top + 120 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={120} height={120}>
          <Circle cx={60} cy={60} r={60} fill="rgba(29,78,216,0.14)" />
          <Circle cx={60} cy={60} r={15} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={4} />
        </Svg>
      </View>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.sheetTitle} accessibilityRole="header">
          Show where you are on the map
        </Text>
        <Text style={styles.sheetBody}>iPhone will ask next. Here is what your location is used for:</Text>
        <View style={styles.reasons}>
          {reasons.map((r) => (
            <View key={r} style={styles.reason}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path d="M5 12l5 5 9-10" fill="none" stroke="#15803D" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={styles.reasonText}>{r}</Text>
            </View>
          ))}
        </View>
        <PrimaryButton label="Continue" onPress={onContinue} />
        <Pressable
          onPress={onLater}
          accessibilityRole="button"
          accessibilityLabel="Not now: I'll press where things are"
          style={styles.later}
        >
          <Text style={styles.laterText}>Not now: I&apos;ll press where things are</Text>
        </Pressable>
      </View>
    </View>
  );
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.primary}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

function AppIcon() {
  return (
    <Svg width={120} height={120} viewBox="0 0 120 120" accessibilityLabel="App icon">
      <Rect width={120} height={120} rx={28} fill="#0F172A" />
      <Path d="M60 22c-15.5 0-28 12.3-28 27.6C32 70 60 98 60 98s28-28 28-48.4C88 34.3 75.5 22 60 22z" fill="#F59E0B" />
      <Ellipse cx={60} cy={56} rx={9} ry={7.5} fill="#0F172A" />
      <Circle cx={47.5} cy={45} r={4} fill="#0F172A" />
      <Circle cx={55} cy={38} r={4} fill="#0F172A" />
      <Circle cx={65} cy={38} r={4} fill="#0F172A" />
      <Circle cx={72.5} cy={45} r={4} fill="#0F172A" />
    </Svg>
  );
}

function HoldPicture() {
  const t = useTheme();
  return (
    <Svg width={168} height={168} viewBox="0 0 168 168">
      <Circle cx={84} cy={84} r={82} fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={2} strokeDasharray="6 6" />
      <Circle cx={84} cy={84} r={50} fill="rgba(255,255,255,0.9)" stroke="#E2E8F0" strokeWidth={8} />
      <Circle
        cx={84}
        cy={84}
        r={50}
        fill="none"
        stroke={t.ink}
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray="314"
        strokeDashoffset={110}
        rotation={-90}
        origin="84, 84"
      />
      <Circle cx={84} cy={84} r={20} fill="rgba(15,23,42,0.18)" />
      <Circle cx={84} cy={84} r={9} fill={t.ink} />
    </Svg>
  );
}

const WEDGES = {
  top: 'M-35.4 -35.4 L-118.8 -118.8 A168 168 0 0 1 118.8 -118.8 L35.4 -35.4 A50 50 0 0 0 -35.4 -35.4 Z',
  right: 'M35.4 -35.4 L118.8 -118.8 A168 168 0 0 1 118.8 118.8 L35.4 35.4 A50 50 0 0 0 35.4 -35.4 Z',
  bottom: 'M35.4 35.4 L118.8 118.8 A168 168 0 0 1 -118.8 118.8 L-35.4 35.4 A50 50 0 0 0 35.4 35.4 Z',
  left: 'M-35.4 35.4 L-118.8 118.8 A168 168 0 0 1 -118.8 -118.8 L-35.4 -35.4 A50 50 0 0 0 -35.4 35.4 Z',
};

function DragPicture() {
  const t = useTheme();
  return (
    <Svg width={336} height={336} viewBox="-168 -168 336 336">
      <G stroke="#FFFFFF" strokeWidth={4}>
        <Path d={WEDGES.top} fill="#DBEAFE" />
        <Path d={WEDGES.right} fill="#F1F5F9" />
        <Path d={WEDGES.bottom} fill="#DCFCE7" />
        <Path d={WEDGES.left} fill="#EDE9FE" />
      </G>
      <Path d="M-35.4 35.4 L-100 100 A141 141 0 0 1 -100 -100 L-35.4 -35.4 A50 50 0 0 0 -35.4 35.4 Z" fill="#7C3AED" />
      <G fontSize={15} fontWeight="700" textAnchor="middle">
        <SvgText x={0} y={-108} fill="#1D4ED8">Found</SvgText>
        <SvgText x={112} y={5} fill="#94A3B8">Social</SvgText>
        <SvgText x={0} y={118} fill="#15803D">Behavior</SvgText>
        <SvgText x={-112} y={5} fill="#FFFFFF">Hazard</SvgText>
      </G>
      <Circle cx={0} cy={0} r={46} fill="#FFFFFF" />
      <Line x1={-14} y1={0} x2={-128} y2={0} stroke={t.ink} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round" />
      <Circle cx={-128} cy={0} r={14} fill="rgba(15,23,42,0.2)" stroke={t.ink} strokeWidth={3} />
    </Svg>
  );
}

function PickPicture() {
  const t = useTheme();
  return (
    <Svg width={336} height={336} viewBox="-168 -168 336 336">
      <G stroke="#FFFFFF" strokeWidth={4}>
        <Path d={WEDGES.top} fill="#7C3AED" />
        <Path d={WEDGES.right} fill="#EDE9FE" />
        <Path d={WEDGES.bottom} fill="#EDE9FE" />
        <Path d={WEDGES.left} fill="#EDE9FE" />
      </G>
      <G fontSize={14} fontWeight="700" textAnchor="middle" fill="#5B21B6">
        <SvgText x={0} y={-108} fill="#FFFFFF">Glass</SvgText>
        <SvgText x={108} y={-3}>Aggressive</SvgText>
        <SvgText x={108} y={14}>animal</SvgText>
        <SvgText x={0} y={118}>Chemicals</SvgText>
        <SvgText x={-108} y={-3}>Unknown</SvgText>
        <SvgText x={-108} y={14}>substance</SvgText>
      </G>
      <Circle cx={0} cy={0} r={46} fill="#FFFFFF" />
      <SvgText x={0} y={5} fontSize={13} fontWeight="700" textAnchor="middle" fill="#7C3AED">
        Hazard
      </SvgText>
      <Line x1={0} y1={-20} x2={0} y2={-118} stroke={t.ink} strokeWidth={3} strokeDasharray="6 6" strokeLinecap="round" />
      <Circle cx={0} cy={-130} r={14} fill="rgba(15,23,42,0.2)" stroke={t.ink} strokeWidth={3} />
    </Svg>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  welcomeBg: { backgroundColor: t.background },
  dim: { backgroundColor: 'rgba(15,23,42,0.28)' },
  welcome: { flex: 1, paddingHorizontal: 24, justifyContent: 'space-between' },
  welcomeTop: { alignItems: 'center', gap: 20 },
  welcomeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', color: t.ink, textAlign: 'center' },
  welcomeLine: { fontSize: 18, lineHeight: 27, color: t.body, textAlign: 'center' },
  kinds: { gap: 14 },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kindDot: { width: 12, height: 12, borderRadius: 6 },
  kindText: { fontSize: 15, color: t.body, flexShrink: 1 },
  hint: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  hintText: {
    backgroundColor: t.surface,
    color: t.ink,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    overflow: 'hidden',
  },
  picture: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: t.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 14,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.line },
  dotOn: { width: 22, backgroundColor: t.primary },
  stepText: { fontSize: 13, fontWeight: '600', color: t.muted },
  sheetTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: t.ink },
  sheetBody: { fontSize: 16, lineHeight: 24, color: t.body },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 6 },
  flex: { flex: 1 },
  skip: {
    width: 96,
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: t.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { fontSize: 16, fontWeight: '600', color: t.body },
  primary: { height: 56, borderRadius: 16, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: t.onPrimary, fontSize: 17, fontWeight: '700' },
  reasons: { gap: 12 },
  reason: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  reasonText: { fontSize: 15, lineHeight: 22, color: t.ink, flex: 1 },
  later: { height: 48, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: 16, fontWeight: '600', color: t.body },
});
