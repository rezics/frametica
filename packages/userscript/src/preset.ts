import type { Feature, Site } from '@frametica/contracts';
import type { Plugin } from '@frametica/core';

export interface Preset {
  readonly id: Site;
  readonly name: string;
  readonly services: readonly Plugin[];
  readonly features: readonly Feature[];
}

export function definePreset(preset: Preset): Preset {
  for (const { id, plugins, dependencies } of preset.features) {
    if (!plugins.length || dependencies?.some((dep) => !preset.features.some((feature) => feature.id === dep))) {
      throw new Error('Invalid feature definition: ' + id);
    }
  }
  return preset;
}
