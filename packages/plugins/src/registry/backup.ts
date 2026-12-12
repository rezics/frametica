import type { Feature, Preferences, Site } from '@frametica/contracts';
import { normalizePreferences, record } from '../preferences';
import { retainCommandKeys } from './migration';
import { packageId } from './source';
import type { Installation } from './source';

const format = 'frametica.settings.v1';

function commandActions(installations: readonly Installation[]) {
  return Object.fromEntries(
    installations.flatMap(({ origin, pkg }) =>
      pkg.commands.map(({ id, action }) => [packageId(origin, pkg) + '/' + id, action] as const),
    ),
  );
}

export function exportBackup(site: Site, settings: Preferences, installations: readonly Installation[]) {
  return JSON.stringify({ format, site, settings, commandActions: commandActions(installations) }, null, 2);
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validAppearance(value: unknown) {
  if (!object(value)) return false;
  const { skin, theme, language, density, dockSide, hiddenTools, toolOrder } = value;
  return (
    typeof skin === 'string' &&
    (theme === 'system' || theme === 'dark' || theme === 'light') &&
    (language === 'zh' || language === 'en') &&
    (density === 'comfortable' || density === 'compact') &&
    (dockSide === 'left' || dockSide === 'right' || dockSide === 'hidden') &&
    [hiddenTools, toolOrder].every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'))
  );
}

function validShortcut(entry: unknown) {
  return (
    object(entry) &&
    typeof entry.enabled === 'boolean' &&
    Array.isArray(entry.bindings) &&
    entry.bindings.every(
      (binding: unknown) =>
        object(binding) &&
        typeof binding.key === 'string' &&
        !!binding.key &&
        binding.key.length <= 80 &&
        typeof binding.enabled === 'boolean' &&
        (binding.defaultKey === undefined || typeof binding.defaultKey === 'string'),
    )
  );
}

function parse(json: string, site: Site, zh: boolean) {
  const error = new Error(
    zh
      ? '请选择当前脚本导出的完整 Frametica 设置备份。'
      : 'Choose a complete Frametica settings backup for this edition.',
  );
  let input;
  try {
    input = record(JSON.parse(json));
  } catch {
    throw error;
  }
  const settings = record(input.settings);
  const { enabled, options, appearance, shortcuts, speedPresets } = settings;
  if (
    input.format !== format ||
    input.site !== site ||
    !object(enabled) ||
    !object(options) ||
    !object(shortcuts) ||
    !validAppearance(appearance) ||
    !Array.isArray(speedPresets) ||
    !speedPresets.every((item: unknown) => typeof item === 'number' && Number.isFinite(item) && item > 0) ||
    !Object.keys(enabled).length ||
    Object.keys(enabled).length !== Object.keys(options).length ||
    !Object.entries(enabled).every(
      ([id, flag]) =>
        typeof flag === 'boolean' &&
        object(options[id]) &&
        Object.values(options[id]).every(
          (item) => typeof item === 'string' || typeof item === 'boolean' || Number.isFinite(item),
        ),
    ) ||
    !Object.values(shortcuts).every(validShortcut) ||
    (input.commandActions !== undefined && !object(input.commandActions))
  )
    throw error;
  return { settings, enabled, actions: input.commandActions };
}

export function restoreBackup(
  json: string,
  site: Site,
  current: Preferences,
  installed: readonly Feature[],
  installations: readonly Installation[],
) {
  const backup = parse(json, site, current.appearance.language === 'zh');
  const normalized = normalizePreferences(backup.settings, site, installed);
  const enabled = { ...current.enabled };
  const options = { ...current.options };
  for (const id of Object.keys(enabled)) {
    if (!Object.hasOwn(backup.enabled, id)) continue;
    enabled[id] = normalized.enabled[id]!;
    options[id] = normalized.options[id]!;
  }
  // A package installed after the backup may be using a custom command or a repurposed key.
  const shortcuts = { ...normalized.shortcuts };
  for (const [key, action] of Object.entries(commandActions(installations))) {
    const id = key.slice(0, key.lastIndexOf('/'));
    if (Object.hasOwn(backup.enabled, id) && (!backup.actions || backup.actions[key] === action)) continue;
    if (current.shortcuts[key]) shortcuts[key] = current.shortcuts[key];
    else delete shortcuts[key];
    const command = key.slice(id.length + 1);
    const value = current.options[id]?.[command];
    if (value !== undefined) options[id] = { ...options[id], [command]: value };
  }
  const settings = { ...normalized, enabled, options, shortcuts };
  return { ...settings, ...retainCommandKeys(settings, installations) };
}
