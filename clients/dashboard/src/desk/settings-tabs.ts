export const SETTINGS_IDS = ['team', 'billing', 'brand'] as const;
export type SettingsTab = (typeof SETTINGS_IDS)[number];
