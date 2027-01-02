import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  RADIAL_CATEGORIES,
  RING_INNER_RADIUS,
  RING_OUTER_RADIUS,
  wedgeCount,
  type RadialState,
} from '@dog-hazard-map/core';
import { CATEGORY_COLORS, INK } from '../theme/colors';
import { polar, wedgePath } from './wedgePath';
import { useTheme, useThemedStyles } from '../theme/useTheme';
import type { Palette } from '../theme/palette';

const LABEL_WIDTH = 96;
const LABEL_HEIGHT = 48;

/** Draws the open radial menu. Touches pass through; the gesture lives on the map. */
export function RadialMenuOverlay({ state }: { state: RadialState }) {
  const t = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (state.phase === 'closed') return null;

  const count = wedgeCount(state);
  const category = state.phase === 'option' ? RADIAL_CATEGORIES[state.categoryIndex] : null;
  const labelRadius = (RING_INNER_RADIUS + RING_OUTER_RADIUS) / 2 + 6;

  const wedges = Array.from({ length: count }, (_, i) => {
    const cat = category ?? RADIAL_CATEGORIES[i];
    const color = t.category[cat.id];
    const isHighlighted = state.highlighted === i;
    const disabled = !category && !cat.enabled;
    const label = category ? category.options[i].label : cat.label;
    const sub = disabled ? 'Coming soon' : null;
    return { i, color, isHighlighted, disabled, label, sub };
  });

  const title = !state.armed
    ? 'Slide to the centre first'
    : state.phase === 'category'
      ? 'Drag out to the edge to open'
      : 'Drag to an option and let go';

  const fillOuter = RING_INNER_RADIUS + (RING_OUTER_RADIUS - RING_INNER_RADIUS) * state.fill;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="radial-menu">
      <View style={[StyleSheet.absoluteFill, styles.dim]} />

      <View style={[styles.header, { top: state.center.y - RING_OUTER_RADIUS - 58 }]}>
        <View style={[styles.chip, { backgroundColor: category ? t.category[category.id] : t.primary }]}>
          <Text style={styles.chipText}>{category ? category.label : 'Log'}</Text>
        </View>
        <Text style={styles.title}>{title}</Text>
      </View>

      <Svg style={StyleSheet.absoluteFill}>
        {wedges.map((w) => {
          const d = wedgePath(state.center, w.i, count, RING_INNER_RADIUS, RING_OUTER_RADIUS);
          const solid = category !== null;
          return (
            <Path
              key={`w${w.i}`}
              d={d}
              fill={solid ? (w.isHighlighted ? w.color : t.surface) : w.color}
              opacity={solid ? 1 : w.disabled ? 0.7 : 0.38}
              stroke={w.isHighlighted || solid ? t.pinOutline : w.color}
              strokeWidth={w.isHighlighted ? 4 : 10}
              strokeLinejoin="round"
            />
          );
        })}
        {!category && state.highlighted !== null && state.fill > 0 && (
          <Path
            d={wedgePath(state.center, state.highlighted, count, RING_INNER_RADIUS, fillOuter)}
            fill={wedges[state.highlighted].color}
            stroke={wedges[state.highlighted].color}
            strokeWidth={6}
            strokeLinejoin="round"
          />
        )}
      </Svg>

      <View
        style={[
          styles.centre,
          { left: state.center.x - 32, top: state.center.y - 32 },
          !state.armed && styles.centreWaiting,
        ]}
      />

      {wedges.map((w) => {
        const p = polar(state.center, labelRadius, (360 / count) * w.i);
        const onColour = category === null || w.isHighlighted;
        return (
          <View
            key={`l${w.i}`}
            style={[styles.label, { left: p.x - LABEL_WIDTH / 2, top: p.y - LABEL_HEIGHT / 2 }]}
          >
            <Text style={[styles.labelText, { color: onColour ? '#FFFFFF' : t.ink }]}>{w.label}</Text>
            {w.sub && <Text style={styles.subText}>{w.sub}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (t: Palette) =>
  StyleSheet.create({
  dim: { backgroundColor: 'rgba(15,23,42,0.58)' },
  header: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14 },
  chipText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  centre: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: t.pinOutline,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  centreWaiting: { backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 3 },
  label: {
    position: 'absolute',
    width: LABEL_WIDTH,
    height: LABEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelText: { fontSize: 14, fontWeight: '700', textAlign: 'center', lineHeight: 17 },
  subText: { fontSize: 11, color: '#E2E8F0', textAlign: 'center' },
});
