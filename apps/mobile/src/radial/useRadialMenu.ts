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
  type RadialState,
} from '@dog-hazard-map/core';

/**
 * Wires the press-and-hold gesture to the radial menu's rules in core.
 * Returns the gesture to attach to the map and the menu's current state.
 */
export function useRadialMenu(onPick: (pick: RadialPick) => void) {
  const { width, height } = useWindowDimensions();
  const [state, setState] = useState<RadialState>(closedMenu);

  // The gesture callbacks are created once, so they read the latest values from refs.
  const stateRef = useRef<RadialState>(closedMenu);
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
      .onStart((e) => apply({ type: 'open', at: { x: e.x, y: e.y }, screen: screenRef.current }))
      .onUpdate((e) => apply({ type: 'move', to: { x: e.x, y: e.y } }))
      .onFinalize(() => {
        if (stateRef.current.phase === 'closed') return;
        const pick = pickOnRelease(stateRef.current);
        apply({ type: 'release' });
        if (pick) onPickRef.current(pick);
      });
  }, []);

  return { gesture, state };
}
