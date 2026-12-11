import type { FeatureOption } from '@frametica/contracts';
import type { Plugin } from '@frametica/core';

export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly match: readonly string[];
  readonly exclude?: readonly string[];
  readonly plugins: readonly Plugin[];
  readonly features: readonly FeatureOption[];
  readonly speedStep: number;
  readonly showSpeedPanelSetting?: boolean;
}

export function definePreset(preset: Preset): Preset {
  const pluginIds = new Set(preset.plugins.map(({ id }) => id));
  for (const feature of preset.features) {
    if (!pluginIds.has(feature.id)) throw new Error(`${preset.id} configures an absent plugin: ${feature.id}`);
  }
  return preset;
}
