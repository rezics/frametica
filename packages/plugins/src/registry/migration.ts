import type { Preferences, ShortcutPreference } from '@frametica/contracts';
import type { CommandSettings, Installation, Package } from './source';

// A command key may be reused by a new action. Never transfer its keystrokes or numeric values across actions.
export function versionChange(
  id: string,
  before: Installation,
  pkg: Package,
  settings: Preferences,
  rollback: boolean,
) {
  const active = settings.options[id] ?? {};
  const shortcuts = { ...settings.shortcuts };
  const values: Record<string, number> = {};
  const keys: Record<string, ShortcutPreference> = {};
  for (const command of before.pkg.commands) {
    const key = id + '/' + command.id;
    const binding = shortcuts[key];
    const value = active[command.id];
    if (binding) keys[key] = binding;
    if (typeof value === 'number') values[command.id] = value;
    delete shortcuts[key];
  }
  const saved: CommandSettings = { options: values, shortcuts: keys };
  const restore = rollback ? before.previousConfig : undefined;
  const next: Record<string, number> = {};
  for (const command of pkg.commands) {
    const key = id + '/' + command.id;
    const old = before.pkg.commands.find((item) => item.id === command.id && item.action === command.action);
    if (!restore && !old) continue;
    const config = restore ?? saved;
    const binding = config.shortcuts[key];
    const value = config.options[command.id];
    if (binding) shortcuts[key] = binding;
    // Unchanged defaults follow the new release. A rollback restores the exact previous values.
    if (value !== undefined && (restore || value !== old?.value)) next[command.id] = value;
  }
  const installation: Installation = {
    origin: before.origin,
    pkg,
    previous: rollback ? undefined : before.pkg,
    previousConfig: rollback || !before.pkg.commands.length ? undefined : saved,
  };
  return { installation, settings: { shortcuts, options: { ...settings.options, [id]: next } } };
}

export function retainCommandKeys(settings: Preferences, installations: readonly Installation[]) {
  const commands = new Set(
    installations.flatMap(({ origin, pkg }) =>
      pkg.commands.map((command) => origin.id + '/' + pkg.id + '/' + command.id),
    ),
  );
  const keep = (key: string) => !key.includes('/') || commands.has(key);
  return {
    shortcuts: Object.fromEntries(Object.entries(settings.shortcuts).filter(([key]) => keep(key))),
    appearance: {
      ...settings.appearance,
      toolOrder: settings.appearance.toolOrder.filter(keep),
      hiddenTools: settings.appearance.hiddenTools.filter(keep),
    },
  };
}
