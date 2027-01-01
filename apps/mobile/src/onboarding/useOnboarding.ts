import { useCallback, useEffect, useState } from 'react';
import type { OnboardingState } from '@dog-hazard-map/core';
import { useServices } from '../services/AppServices';

/**
 * Whether the first-launch flow still needs showing, and whether location may
 * be asked for yet. Until it has loaded, nothing asks for location.
 */
export function useOnboarding() {
  const { onboarding } = useServices();
  const [state, setState] = useState<OnboardingState | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    onboarding
      .load()
      .catch(() => null)
      .then((loaded) => {
        if (cancelled) return;
        setState(loaded);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [onboarding]);

  const save = useCallback(
    (next: OnboardingState) => {
      setState(next);
      onboarding.save(next).catch(() => {});
    },
    [onboarding],
  );

  /** The flow is over: `locationLater` is true when they chose "Not now". */
  const finish = useCallback((locationLater: boolean) => save({ done: true, locationLater }), [save]);
  const turnOnLocation = useCallback(() => save({ done: true, locationLater: false }), [save]);

  const showFlow = ready && !state?.done;
  const locationAllowed = ready && !!state?.done && !state.locationLater;
  const locationPutOff = ready && !!state?.done && state.locationLater;
  return { showFlow, locationAllowed, locationPutOff, finish, turnOnLocation };
}
