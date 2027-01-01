import Storage from 'expo-sqlite/kv-store';
import type { OnboardingState } from '@dog-hazard-map/core';
import type { OnboardingStore } from '../services/AppServices';

const KEY = 'onboarding';

/** Remembers that the first-launch flow is done, and whether location was put off. */
export const kvOnboardingStore: OnboardingStore = {
  async load() {
    const raw = await Storage.getItem(KEY);
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw) as Partial<OnboardingState>;
      return { done: saved.done === true, locationLater: saved.locationLater === true };
    } catch {
      return null;
    }
  },
  async save(state) {
    await Storage.setItem(KEY, JSON.stringify(state));
  },
};
