import { players, preferences, shortcuts } from '@frametica/contracts';
import type { Feature, Player, PreferencesService } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import type { Capability, PluginContext } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import type { ToolRegistry } from '@frametica/ui/tools';
import { createModal } from '@frametica/ui/viewer';
import { PanelLeft, PanelRight, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComponentType } from 'react';
import type { PlaybackElement } from '../shared/video';

type Metadata = Pick<
  Feature,
  'id' | 'icon' | 'label' | 'description' | 'group' | 'settings' | 'dependencies' | 'permissions'
> & {
  zh: NonNullable<Feature['zh']>;
};
export interface Controls {
  t: (english: string, chinese: string) => string;
  close: () => void;
}
export interface Session {
  ctx: PluginContext;
  settings: PreferencesService;
  video: PlaybackElement & Partial<HTMLVideoElement>;
  signal: AbortSignal;
  current(this: void): Player | undefined;
  show(this: void, panel: ComponentType<Controls>): void;
}
interface Key<C> {
  id: string;
  label: string;
  zh: string;
  key?: string;
  repeat?: boolean;
  run: (controller: C) => void;
}

// A small non-modal panel leaves native seeking, playback and the picture itself accessible.
function Panel({
  settings,
  metadata,
  Icon,
  close,
  Content,
}: {
  settings: PreferencesService;
  metadata: Metadata;
  Icon: LucideIcon;
  close: () => void;
  Content: ComponentType<Controls>;
}) {
  const { appearance } = useSyncExternalStore(settings.watch, settings.get);
  const t: Controls['t'] = (english, chinese) => (appearance.language === 'zh' ? chinese : english);
  const [left, setLeft] = useState(appearance.dockSide === 'left');
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    // The dock opens on the same side. Let it take this space back when choosing another tool.
    const dismiss = (event: Event) => {
      if (event.composedPath().some((node) => node instanceof HTMLElement && node.hasAttribute('data-frametica-tools')))
        close();
    };
    document.addEventListener('focusin', dismiss, true);
    return () => document.removeEventListener('focusin', dismiss, true);
  }, [close]);
  return (
    <section
      ref={ref}
      role="dialog"
      aria-labelledby="fm-playback-title"
      tabIndex={-1}
      data-tool={metadata.id}
      className={
        'fixed bottom-4 z-[2147483101] flex max-h-[calc(100dvh-32px)] w-[min(332px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border border-border bg-background text-sm text-foreground shadow-surface outline-none ' +
        (left ? 'left-4 sm:left-12' : 'right-4 sm:right-12')
      }
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-border py-2 pr-2 pl-4">
        <Icon className="mr-1.5 text-primary" size={17} aria-hidden="true" />
        <h2 id="fm-playback-title" className="min-w-0 flex-1 font-semibold">
          {t(metadata.label, metadata.zh.label)}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setLeft(!left)}
          aria-label={left ? t('Move to right', '移至右侧') : t('Move to left', '移至左侧')}
        >
          {left ? <PanelRight size={16} aria-hidden="true" /> : <PanelLeft size={16} aria-hidden="true" />}
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={t('Close', '关闭')} onClick={close}>
          <X size={17} aria-hidden="true" />
        </Button>
      </header>
      <div className="grid gap-3 overflow-y-auto p-4">
        <Content t={t} close={close} />
      </div>
    </section>
  );
}

const panels = new WeakMap<ToolRegistry, ReturnType<typeof createModal>>();

export function tool<C extends { open(): void }>(
  metadata: Metadata,
  Icon: LucideIcon,
  start: (session: Session) => C,
  keys: readonly Key<C>[] = [],
  requires: readonly Capability<unknown>[] = [],
): Feature {
  const plugin = definePlugin({
    id: metadata.id,
    requires: [players, preferences, toolsPanel, shortcuts, ...requires],
    activate(ctx) {
      const service = ctx.get(players);
      const settings = ctx.get(preferences);
      const tools = ctx.get(toolsPanel);
      const modal = createModal('playback-tools');
      let active: { player: Player; controller: C; scope: AbortController } | undefined;

      // Media state survives panel dismissal, but never follows reused video tags across navigation.
      function same(a: Player, b: Player | undefined) {
        return a.id === b?.id && a.mediaId === b.mediaId && a.element === b.element;
      }
      function clear() {
        active?.scope.abort();
        active = undefined;
        if (panels.get(tools) === modal) panels.delete(tools);
        modal.dispose();
      }
      function get() {
        const player = service.current();
        if (active && same(active.player, player)) return active.controller;
        clear();
        if (!player) return;
        const scope = new AbortController();
        const controller = start({
          ctx,
          settings,
          video: player.element as Session['video'],
          signal: scope.signal,
          current() {
            const now = service.current();
            return !scope.signal.aborted && same(player, now) ? now : undefined;
          },
          show(Content) {
            if (scope.signal.aborted || !same(player, service.current())) return;
            const previous = panels.get(tools);
            if (previous !== modal) previous?.dispose();
            panels.set(tools, modal);
            modal.open(({ close }) => (
              <Panel settings={settings} metadata={metadata} Icon={Icon} close={close} Content={Content} />
            ));
          },
        });
        active = { player, scope, controller };
        return controller;
      }
      ctx.onDispose(clear);
      ctx.onDispose(
        service.watch(() => {
          if (active && !same(active.player, service.current())) clear();
        }),
      );
      ctx.onDispose(
        tools.add({
          id: metadata.id,
          label: metadata.label,
          zh: metadata.zh.label,
          icon: <Icon size={17} aria-hidden="true" />,
          open: () => get()?.open(),
        }),
      );
      for (const key of keys) {
        ctx.onDispose(
          ctx.get(shortcuts).register({
            id: metadata.id + '.' + key.id,
            label: key.label,
            zh: key.zh,
            defaults: key.key ? [key.key] : [],
            repeat: key.repeat,
            run: () => {
              const controller = get();
              if (controller) key.run(controller);
            },
          }),
        );
      }
    },
  });
  return { ...metadata, optional: true, defaultEnabled: true, plugins: [plugin] };
}

export function state<T>(initial: T) {
  let value = initial;
  const changed = notifications();
  const get = () => value;
  return {
    get,
    set(next: T) {
      value = next;
      changed.emit();
    },
    useValue() {
      return useSyncExternalStore(changed.watch, get);
    },
  };
}
