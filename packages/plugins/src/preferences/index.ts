import type {
  Appearance,
  FeatureOption,
  OptionValue,
  Preferences,
  SettingField,
  ShortcutBinding,
  ShortcutPreferences,
  Site,
} from '@frametica/contracts';

const initialSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

export function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

export function normalizeShortcuts(value: unknown): ShortcutPreferences {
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

function toolIds(value: unknown): readonly string[] {
  return Object.freeze(
    Array.isArray(value)
      ? [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length < 160))]
      : [],
  );
}

function normalizeAppearance(value: unknown, site: Site, installed: readonly FeatureOption[]): Appearance {
  const { skin, theme, language, density, dockSide, toolOrder, hiddenTools } = record(value);
  return Object.freeze({
    skin: typeof skin === 'string' && installed.some((item) => item.theme && item.id === skin) ? skin : 'auto',
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    language: language === 'zh' || language === 'en' ? language : site === 'bilibili' ? 'zh' : 'en',
    density: density === 'compact' ? 'compact' : 'comfortable',
    dockSide: dockSide === 'left' || dockSide === 'hidden' ? dockSide : 'right',
    toolOrder: toolIds(toolOrder),
    hiddenTools: toolIds(hiddenTools),
  });
}

function normalizeField(field: SettingField, value: unknown): OptionValue {
  switch (field.type) {
    case 'number':
      if (typeof value === 'number' && Number.isFinite(value) && field.min <= value && value <= field.max) return value;
      break;
    case 'text':
      if (typeof value === 'string') return value.slice(0, 16384);
      break;
    case 'boolean':
      if (typeof value === 'boolean') return value;
      break;
    case 'select':
      if (typeof value === 'string' && field.options.some((item) => item.value === value)) return value;
  }
  return field.default;
}

export function normalizePreferences(value: unknown, site: Site, installed: readonly FeatureOption[]): Preferences {
  const input = record(value);
  const options = record(input.options);
  const flags = record(input.enabled);
  const speeds = Array.isArray(input.speedPresets)
    ? input.speedPresets.filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item > 0)
    : initialSpeeds;
  return Object.freeze({
    appearance: normalizeAppearance(input.appearance, site, installed),
    speedPresets: Object.freeze([...new Set(speeds)].sort((a, b) => a - b)),
    shortcuts: normalizeShortcuts(input.shortcuts),
    enabled: Object.freeze(
      Object.fromEntries(
        installed.map(({ id, defaultEnabled, theme }) => [
          id,
          theme ? true : typeof flags[id] === 'boolean' ? flags[id] : defaultEnabled,
        ]),
      ),
    ),
    options: Object.freeze(
      Object.fromEntries(
        installed.map(({ id, settings }) => {
          // Up through 0.3 the speed values lived at the root of the settings object.
          const saved = record(options[id] ?? (id === 'playback-speed' ? input : undefined));
          const fields = Object.entries(settings ?? {}).map(([key, field]) => [key, normalizeField(field, saved[key])]);
          return [id, Object.freeze(Object.fromEntries(fields))];
        }),
      ),
    ),
  });
}
