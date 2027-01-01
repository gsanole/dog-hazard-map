import { useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  HOLD_TO_OPEN_MS,
  closedMenu,
  pickOnRelease,
  radialReducer,
  type RadialEvent,
  type RadialPick,
  type Point,
  type RadialState,
} from '@dog-hazard-map/core';

/**
 * Wires the press-and-hold gesture to the radial menu's rules in core.
 * Returns the gesture to attach to the map and the menu's current state.
 * `onPick` also gets the screen point where the hold started.
 */
export function useRadialMenu(onPick: (pick: RadialPick, pressedAt: Point) => void) {
  const { width, height } = useWindowDimensions();
  const [state, setState] = useState<RadialState>(closedMenu);

  // The gesture callbacks are created once, so they read the latest values from refs.
  const stateRef = useRef<RadialState>(closedMenu);
  const pressedAtRef = useRef<Point>({ x: 0, y: 0 });
  const screenRef = useRef({ width, height });
  screenRef.current = { width, height };
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const gesture = useMemo(() => {
    const apply = (event: RadialEvent) => {
      stateRef.current = radialReducer(stateRef.current, event);
      setState(stateRef.current);
    };

    return Gesture.Pan()
      .activateAfterLongPress(HOLD_TO_OPEN_MS)
      .runOnJS(true)
      .withTestId('radial-menu-gesture')
      .onStart((e) => {
        pressedAtRef.current = { x: e.x, y: e.y };
        apply({ type: 'open', at: pressedAtRef.current, screen: screenRef.current });
      })
      .onUpdate((e) => {
        apply({ type: 'move', to: { x: e.x, y: e.y } });
      })
      .onFinalize(() => {
        if (stateRef.current.phase === 'closed') return;
        const pick = pickOnRelease(stateRef.current);
        apply({ type: 'release' });
        if (pick) onPickRef.current(pick, pressedAtRef.current);
      });
  }, []);

  return { gesture, state };
}
