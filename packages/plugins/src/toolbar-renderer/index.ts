import { players, preferences, toolbar } from '@frametica/contracts';
import type { Player, PlayerService, ToolbarContribution } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { installUiTheme } from '@frametica/ui/surface';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { selectSlot } from './placement';
import type { Placement } from './placement';

const styles = `
  :host { display: inline-flex; position: relative; vertical-align: top; }
  :host([data-frametica-toolbar="floating"]) { position: fixed; bottom: 16px; right: 16px; z-index: 2147483000; }
  .bar { display: inline-flex; align-items: center; gap: 4px; box-sizing: border-box; color: var(--fm-foreground);
    font: 500 13px/1.2 system-ui, sans-serif; padding: 3px; }
  :host([data-frametica-toolbar="native"]) .bar { height: var(--ytp-controls-height, 36px); }
  :host([data-frametica-toolbar="floating"]) .bar { padding: 5px; }
  .bar.vertical, .bar.vertical .group { flex-direction: column; }
  .group { display: inline-flex; align-items: center; gap: 2px; }
  .group + .group { border-inline-start: 1px solid var(--fm-border); padding-inline-start: 4px; }
  button, output { box-sizing: border-box; font: inherit; color: inherit; min-width: 24px; white-space: nowrap; }
  button { border: 0; border-radius: 5px; padding: 5px; background: transparent; cursor: pointer; }
  button svg { display: block; }
  button:hover:not(:disabled) { background: var(--fm-accent); }
  button:focus-visible { outline: 2px solid var(--fm-focus); outline-offset: -1px; }
  button:disabled { opacity: .45; cursor: default; }
  output { text-align: center; }
  .status { position: absolute; inset-inline-end: 0; bottom: calc(100% + 4px); z-index: 1;
    width: max-content; max-width: min(336px, 88vw); padding: 6px 8px; border-radius: 5px; background: var(--fm-background); }
  .status:empty { clip-path: inset(50%); padding: 0; }
`;

function createMount(placement: Placement, service: PlayerService, language: 'en' | 'zh') {
  const host = element('span');
  host.dataset.frameticaToolbar = placement.surface.kind;
  host.dataset.frameticaSlot = placement.slot.id;
  const root = host.attachShadow({ mode: 'open' });
  const removeTheme = installUiTheme(root);
  const bar = element('div');
  bar.className = `bar ${placement.slot.layout.orientation}`;
  if (placement.surface.kind === 'floating')
    bar.classList.add('rounded-xl', 'border', 'border-border', 'bg-background', 'shadow-surface');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Frametica');
  const status = element('span');
  status.className = 'status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-label', language === 'zh' ? 'Frametica 操作反馈' : 'Frametica feedback');
  bar.append(status);
  root.append(element('style', styles), bar);
  let clearStatus = 0;
  let lastMedia: string | undefined;
  const groups = new Map<
    ToolbarContribution,
    {
      group: HTMLElement;
      update(player: Player): void;
    }
  >();

  // Keep page keyboard shortcuts from receiving keystrokes on our controls.
  root.addEventListener('keydown', (event) => event.stopPropagation());
  root.addEventListener('keyup', (event) => event.stopPropagation());

  function show(message: string) {
    status.textContent = message;
    window.clearTimeout(clearStatus);
    clearStatus = window.setTimeout(() => {
      status.textContent = '';
    }, 4000);
  }

  function createGroup(contribution: ToolbarContribution) {
    const group = element('span');
    group.className = 'group';
    const updates = contribution.controls.map((control) => {
      const label = language === 'zh' && control.zh ? control.zh : control.label;
      if ('value' in control) {
        const output = element('output');
        output.setAttribute('aria-label', label);
        group.append(output);
        return (player: Player) => {
          const value = control.value(player);
          if (output.textContent !== value) output.textContent = value;
        };
      }
      const button = element('button', control.text ?? (control.icon ? '' : label));
      if (control.icon) button.prepend(control.icon());
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      group.append(button);
      let pending = false;
      const refresh = (player: Player) => {
        const disabled = pending || !(control.enabled?.(player) ?? true);
        if (button.disabled !== disabled) button.disabled = disabled;
      };
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const player = service.current();
        if (!player || pending || !(control.enabled?.(player) ?? true)) return;
        pending = true;
        refresh(player);
        const isCurrent = () => {
          const current = service.current();
          return button.isConnected && current?.id === player.id && current.mediaId === player.mediaId;
        };
        try {
          const message = await control.run(player);
          if (message && isCurrent()) show(message);
        } catch (error) {
          if (isCurrent()) show(error instanceof Error ? error.message : 'Frametica could not complete the action.');
        } finally {
          pending = false;
          const current = service.current();
          if (current) refresh(current);
        }
      });
      return refresh;
    });
    return { group, update: (player: Player) => updates.forEach((update) => update(player)) };
  }

  return {
    host,
    language,
    placement,
    update(player: Player, contributions: readonly ToolbarContribution[]) {
      const key = JSON.stringify([player.id, player.mediaId]);
      if (key !== lastMedia) {
        lastMedia = key;
        status.textContent = '';
      }
      for (const [contribution, { group }] of groups) {
        if (!contributions.includes(contribution)) {
          group.remove();
          groups.delete(contribution);
        }
      }
      let previous: HTMLElement | undefined;
      for (const contribution of contributions) {
        let entry = groups.get(contribution);
        if (!entry) {
          entry = createGroup(contribution);
          groups.set(contribution, entry);
        }
        const next = previous ? previous.nextElementSibling : bar.firstElementChild;
        if (next !== entry.group) bar.insertBefore(entry.group, next);
        entry.update(player);
        previous = entry.group;
      }
    },
    dispose() {
      window.clearTimeout(clearStatus);
      removeTheme();
      host.remove();
    },
  };
}

export const toolbarRenderer = definePlugin({
  id: 'toolbar-renderer',
  requires: [players, toolbar, preferences],
  activate(ctx) {
    const service = ctx.get(players);
    const registry = ctx.get(toolbar);
    const settings = ctx.get(preferences);
    const mounts = new Map<string, ReturnType<typeof createMount>>();

    function render() {
      const player = service.current();
      const language = settings.get().appearance.language;
      const placements = new Map<string, { placement: Placement; contributions: ToolbarContribution[] }>();
      if (player) {
        const surfaces = registry.surfaces(player);
        for (const contribution of registry.contributions()) {
          const placement = selectSlot(contribution, surfaces);
          if (!placement) continue;
          const key = JSON.stringify([placement.surface.id, placement.slot.id]);
          const group = placements.get(key);
          if (group) group.contributions.push(contribution);
          else placements.set(key, { placement, contributions: [contribution] });
        }
      }

      for (const [key, mount] of mounts) {
        const next = placements.get(key)?.placement;
        if (
          !next ||
          language !== mount.language ||
          next.slot.container !== mount.placement.slot.container ||
          next.slot.before !== mount.placement.slot.before ||
          next.slot.layout.orientation !== mount.placement.slot.layout.orientation
        ) {
          mount.dispose();
          mounts.delete(key);
        }
      }
      if (!player) return;
      for (const [key, { placement, contributions }] of placements) {
        let mount = mounts.get(key);
        if (!mount) {
          mount = createMount(placement, service, language);
          mounts.set(key, mount);
        }
        if (mount.host.parentElement !== placement.slot.container) {
          placement.slot.container.insertBefore(mount.host, placement.slot.before ?? null);
        }
        mount.update(player, contributions);
      }
    }

    const schedule = onNextFrame(render, ctx.signal);
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(registry.watch(schedule));
    ctx.onDispose(settings.watch(schedule));
    ctx.onDispose(() => {
      for (const mount of mounts.values()) mount.dispose();
    });
    observeDocument(schedule, ctx.signal);
    document.addEventListener('fullscreenchange', schedule, { signal: ctx.signal });
    schedule();
  },
});
