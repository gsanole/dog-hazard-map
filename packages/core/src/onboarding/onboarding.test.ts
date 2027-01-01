import { ONBOARDING_STEPS, nextOnboardingStep } from './onboarding';

describe('first-launch steps', () => {
  it('goes welcome → hold → drag → pick → location', () => {
    expect(ONBOARDING_STEPS).toEqual(['welcome', 'hold', 'drag', 'pick', 'location']);
    expect(nextOnboardingStep('welcome', 'next')).toBe('hold');
    expect(nextOnboardingStep('pick', 'next')).toBe('location');
  });

  it('Skip on any lesson jumps to the location screen', () => {
    expect(nextOnboardingStep('hold', 'skip')).toBe('location');
    expect(nextOnboardingStep('drag', 'skip')).toBe('location');
  });

  it('the location screen is the last step', () => {
    expect(nextOnboardingStep('location', 'next')).toBeNull();
  });
});
