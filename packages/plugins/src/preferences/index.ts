import { preferences } from '@frametica/contracts';
import type { FeatureOption, Preferences, ShortcutBinding, ShortcutPreferences } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';

const initialSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

export interface PreferencesStorage {
  read(): Promise<unknown>;
  write(preferences: Preferences): Promise<void>;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function normalizeShortcuts(value: unknown): ShortcutPreferences {
  return Object.freeze(
    Object.fromEntries(
      Object.entries(record(value)).flatMap(([id, entry]) => {
        const { enabled, bindings } = record(entry);
        if (!Array.isArray(bindings)) return [];
        const keys = new Set<string>();
        const valid = bindings.flatMap((item: unknown): ShortcutBinding[] => {
          const binding = record(item);
          const { key, defaultKey } = binding;
          if (typeof key !== 'string' || !key || key.length > 80 || keys.has(key)) return [];
          keys.add(key);
          return [
            Object.freeze({
              key,
              enabled: binding.enabled !== false,
              ...(typeof defaultKey === 'string' ? { defaultKey } : {}),
            }),
          ];
        });
        return [[id, Object.freeze({ enabled: enabled !== false, bindings: Object.freeze(valid) })]];
      }),
    ),
  );
}

export async function createPreferences(
  storage: PreferencesStorage,
  features: readonly FeatureOption[],
  defaultStep: number,
  apply: (enabled: Preferences['enabled']) => void,
  showSpeedPanelSetting = false,
) {
  function normalize(value: unknown): Preferences {
    const { enabled, speedStep, speedPanel, speedPresets, shortcuts } = record(value);
    const flags = record(enabled);
    const saved = Array.isArray(speedPresets)
      ? speedPresets.filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item > 0)
      : initialSpeeds;
    return Object.freeze({
      speedStep:
        typeof speedStep === 'number' && Number.isFinite(speedStep) && speedStep >= 0.05 && speedStep <= 1
          ? Math.round(speedStep * 100) / 100
          : defaultStep,
      speedPanel: speedPanel === 'advanced' ? 'advanced' : 'native',
      speedPresets: Object.freeze([...new Set(saved)].sort((first, second) => first - second)),
      shortcuts: normalizeShortcuts(shortcuts),
      enabled: Object.freeze(
        Object.fromEntries(
          features.map(({ id, defaultEnabled }) => [id, typeof flags[id] === 'boolean' ? flags[id] : defaultEnabled]),
        ),
      ),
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
  const changed = notifications();

  return {
    initiallyDisabled: Object.entries(current.enabled)
      .filter(([, enabled]) => !enabled)
      .map(([id]) => id),
    plugin: definePlugin({
      id: 'preferences',
      provides: [preferences],
      activate(ctx) {
        ctx.provide(preferences, {
          features,
          showSpeedPanelSetting,
          get: () => current,
          watch: changed.watch,
          update(value) {
            const update = pending.then(async () => {
              if (ctx.signal.aborted) throw new Error('Settings are no longer active.');
              const previous = current;
              const next = normalize({ ...current, ...(typeof value === 'function' ? value(current) : value) });
              apply(next.enabled);
              try {
                await storage.write(next);
              } catch {
                if (!ctx.signal.aborted) apply(previous.enabled);
                throw new Error('Could not save settings.');
              }
              current = next;
              changed.emit();
            });
            pending = update.catch(() => {});
            return update;
          },
        });
      },
    }),
  };
}
