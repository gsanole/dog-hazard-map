import Storage from 'expo-sqlite/kv-store';
import { parseSettings, type Settings } from '@dog-hazard-map/core';
import type { SettingsStore } from '../services/AppServices';

const KEY = 'settings';

/** Keeps settings on the phone. Anything unreadable falls back to the defaults. */
export const kvSettingsStore: SettingsStore = {
  async load() {
    return parseSettings(await Storage.getItem(KEY));
  },
  async save(settings: Settings) {
    await Storage.setItem(KEY, JSON.stringify(settings));
  },
};
