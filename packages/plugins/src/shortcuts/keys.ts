import type { ShortcutAction, ShortcutPreference } from '@frametica/contracts';

const reserved = new Set(['Alt', 'AltGraph', 'Control', 'Dead', 'F11', 'Meta', 'Shift', 'Tab', 'Unidentified']);

export function shortcutKey(event: KeyboardEvent) {
  if (
    !event.key ||
    event.isComposing ||
    event.keyCode === 229 ||
    reserved.has(event.key) ||
    event.getModifierState('AltGraph')
  )
    return;
  const key = event.key === ' ' ? 'Space' : event.key.toLowerCase();
  const shiftedSymbol = key.length === 1 && /[^\p{L}\p{N}]/u.test(key);
  return [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.metaKey && 'Meta',
    event.shiftKey && !shiftedSymbol && 'Shift',
    key,
  ]
    .filter(Boolean)
    .join('+');
}

const keyLabels: Readonly<Record<string, string>> = {
  escape: 'Esc',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
};

export function shortcutLabel(key: string) {
  const base = key.match(/[^+]+$|\+$/)?.[0] ?? key;
  return key.slice(0, -base.length) + (keyLabels[base] ?? base.charAt(0).toUpperCase() + base.slice(1));
}

export function defaultShortcuts(action: ShortcutAction): ShortcutPreference {
  return {
    enabled: true,
    bindings: (action.defaults ?? []).map((key) => ({ key, defaultKey: key, enabled: true })),
  };
}
