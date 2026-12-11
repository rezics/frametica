import { players, preferences, shortcuts } from '@frametica/contracts';
import type { ShortcutAction, ShortcutBinding } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import { defaultShortcuts, shortcutKey } from './keys';

const reservedTargets =
  'input:not([type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], dialog, [data-frametica-modal]';
const activatableTargets =
  'button, a[href], summary, [role="button"], [role="link"], [role="switch"], [role="checkbox"]';

function reserveForPage(event: KeyboardEvent) {
  const activationKey = event.key === ' ' || event.key === 'Enter';
  return event
    .composedPath()
    .some(
      (node) =>
        node instanceof Element &&
        (node.matches(reservedTargets) || (activationKey && node.matches(activatableTargets))),
    );
}

function intercept(event: KeyboardEvent) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

export const shortcutRegistry = definePlugin({
  id: 'shortcut-registry',
  requires: [players, preferences],
  provides: [shortcuts],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const changed = notifications();
    const actions = new Map<string, ShortcutAction>();
    const held = new Set<string>();
    let list: readonly ShortcutAction[] = [];
    function refresh() {
      list = [...actions.values()];
      changed.emit();
    }

    ctx.provide(shortcuts, {
      register(action) {
        if (actions.has(action.id)) throw new Error(`Duplicate shortcut action ${action.id}`);
        actions.set(action.id, action);
        refresh();
        return () => {
          actions.delete(action.id);
          refresh();
        };
      },
      list: () => list,
      watch: changed.watch,
    });

    window.addEventListener(
      'keydown',
      (event) => {
        if (!event.isTrusted || event.defaultPrevented) return;
        const key = shortcutKey(event);
        if (!key || reserveForPage(event)) return;
        const player = service.current();
        if (!player) return;

        const saved = settings.get().shortcuts;
        let blockOriginal = false;
        let match: { action: ShortcutAction; binding: ShortcutBinding } | undefined;
        for (const action of list) {
          const original = action.native && action.defaults?.includes(key);
          const state = saved[action.id];
          if (original && !state) return;
          const preference = state ?? defaultShortcuts(action);
          const binding = preference.enabled
            ? preference.bindings.find((item) => item.enabled && item.key === key)
            : undefined;
          if (original && binding) return;
          if (original) blockOriginal = true;
          if (binding && !match && action.when?.(player, binding) !== false) match = { action, binding };
        }

        if (!match && !blockOriginal) return;
        intercept(event);
        held.add(event.code || event.key);
        if (!match || (event.repeat && !match.action.repeat)) return;
        try {
          void Promise.resolve(match.action.run(player, match.binding, event)).catch((error: unknown) =>
            console.warn('[Frametica] Shortcut failed', error),
          );
        } catch (error) {
          console.warn('[Frametica] Shortcut failed', error);
        }
      },
      { capture: true, signal: ctx.signal },
    );
    window.addEventListener(
      'keyup',
      (event) => {
        if (event.isTrusted && held.delete(event.code || event.key)) intercept(event);
      },
      { capture: true, signal: ctx.signal },
    );
    window.addEventListener('blur', () => held.clear(), { signal: ctx.signal });
  },
});
