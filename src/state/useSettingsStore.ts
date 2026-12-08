import { create } from 'zustand';
import type { Unit } from '../logic/units';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type RecoveryItem,
  type Settings,
} from '../logic/settings';

interface SettingsStore {
  settings: Settings;
  setUnit(unit: Unit): void;
  setRestDefault(seconds: number): void;
  setRecoveryItems(items: RecoveryItem[]): void;
  setHero3d(on: boolean): void;
  setDeviceTilt(on: boolean): void;
  dismissA2hs(): void;
  replaceAll(s: Settings): void;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: loadSettings(),
  setUnit: (unit) => {
    const next = { ...get().settings, unit };
    saveSettings(next);
    set({ settings: next });
  },
  setRestDefault: (restDefaultSeconds) => {
    const next = { ...get().settings, restDefaultSeconds };
    saveSettings(next);
    set({ settings: next });
  },
  setRecoveryItems: (recoveryItems) => {
    const next = { ...get().settings, recoveryItems };
    saveSettings(next);
    set({ settings: next });
  },
  setHero3d: (hero3d) => {
    const next = { ...get().settings, hero3d };
    saveSettings(next);
    set({ settings: next });
  },
  setDeviceTilt: (deviceTilt) => {
    const next = { ...get().settings, deviceTilt };
    saveSettings(next);
    set({ settings: next });
  },
  dismissA2hs: () => {
    const next = { ...get().settings, a2hsDismissed: true };
    saveSettings(next);
    set({ settings: next });
  },
  replaceAll: (s) => {
    saveSettings(s);
    set({ settings: s });
  },
}));

export { DEFAULT_SETTINGS };
