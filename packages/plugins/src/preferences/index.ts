import { preferences } from '@frametica/contracts';
import type { FeatureOption, Preferences } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export interface PreferencesStorage {
  read(): Promise<unknown>;
  write(preferences: Preferences): Promise<void>;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

export async function createPreferences(
  storage: PreferencesStorage,
  features: readonly FeatureOption[],
  defaultStep: number,
  apply: (enabled: Preferences['enabled']) => void,
) {
  function normalize(value: unknown): Preferences {
    const { enabled, speedStep } = record(value);
    const flags = record(enabled);
    return Object.freeze({
      speedStep: typeof speedStep === 'number' && Number.isFinite(speedStep) && speedStep >= 0.05 && speedStep <= 1
        ? Math.round(speedStep * 100) / 100 : defaultStep,
      enabled: Object.freeze(Object.fromEntries(features.map(({ id, defaultEnabled }) => [
        id, typeof flags[id] === 'boolean' ? flags[id] : defaultEnabled,
      ]))),
    });
  }
  let stored: unknown;
  try {
    stored = await storage.read();
  } catch (error) {
    console.warn('[Frametica] Could not read stored settings', error);
  }
  let current = normalize(stored);
  let pending = Promise.resolve();

  return {
    initiallyDisabled: Object.entries(current.enabled).filter(([, enabled]) => !enabled).map(([id]) => id),
    plugin: definePlugin({
      id: 'preferences',
      provides: [preferences],
      activate(ctx) {
        ctx.provide(preferences, {
          features,
          get: () => current,
          update(value) {
            const next = normalize(value);
            const update = pending.then(async () => {
              if (ctx.signal.aborted) throw new Error('Settings are no longer active.');
              const previous = current;
              apply(next.enabled);
              current = next;
              try {
                await storage.write(next);
              } catch {
                current = previous;
                if (!ctx.signal.aborted) apply(previous.enabled);
                throw new Error('Could not save settings.');
              }
            });
            pending = update.catch(() => {});
            return update;
          },
        });
      },
    }),
  };
}
