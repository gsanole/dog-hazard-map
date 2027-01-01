/** The first-launch screens, in order. */
export const ONBOARDING_STEPS = ['welcome', 'hold', 'drag', 'pick', 'location'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** What's saved once the first launch is done. */
export interface OnboardingState {
  done: boolean;
  /** They chose "Not now" for location; the map offers to turn it on. */
  locationLater: boolean;
}

/** The next screen, or null when the flow is over. Skip jumps to the location screen. */
export function nextOnboardingStep(step: OnboardingStep, action: 'next' | 'skip'): OnboardingStep | null {
  if (step === 'location') return null;
  if (action === 'skip') return 'location';
  return ONBOARDING_STEPS[ONBOARDING_STEPS.indexOf(step) + 1];
}
