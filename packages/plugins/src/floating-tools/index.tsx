import { players, playerView, preferences, scriptInfo } from '@frametica/contracts';
import type { PreferencesService } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { createUiSurface } from '@frametica/ui/surface';
import { createToolsRegistry, orderedTools, toolsPanel } from '@frametica/ui/tools';
import type { ToolRegistry } from '@frametica/ui/tools';
import { Box, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

function Dock({
  host,
  registry,
  settings,
  pageOnly,
}: {
  host: HTMLElement;
  registry: ToolRegistry;
  settings: PreferencesService;
  pageOnly: boolean;
}) {
  const [open, setOpen] = useState(false);
  const widgets = useSyncExternalStore(registry.watch, registry.get).filter(
    (widget) => !pageOnly || widget.scope === 'page',
  );
  const { appearance } = useSyncExternalStore(settings.watch, settings.get);
  const chinese = appearance.language === 'zh';
  const title = chinese ? 'Frametica 工具' : 'Frametica tools';
  const tools = orderedTools(widgets, appearance.toolOrder).filter(({ id }) => !appearance.hiddenTools.includes(id));
  const headers = widgets.filter(({ placement }) => placement === 'header');
  const single = !tools.length && headers.length === 1 ? headers[0] : undefined;
  const expanded = open && !single;
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const reenter = () => host.removeAttribute('data-dismissed');
    host.addEventListener('pointerenter', reenter);
    return () => host.removeEventListener('pointerenter', reenter);
  }, [host]);

  useEffect(() => {
    host.toggleAttribute('data-open', expanded);
    if (!expanded) return;
    closeButton.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const path = event.composedPath();
      if (
        path.includes(host) ||
        path.some((target) => target instanceof HTMLElement && target.hasAttribute('data-frametica-modal'))
      )
        return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [host, expanded]);

  function close() {
    host.setAttribute('data-dismissed', '');
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  if (single) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="fm-tools-trigger"
        aria-label={chinese && single.zh ? single.zh : single.label}
        title={chinese && single.zh ? single.zh : single.label}
        onClick={single.open}
      >
        {single.icon}
      </Button>
    );
  }

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        size="icon"
        className="fm-tools-trigger size-10"
        aria-label={title}
        aria-expanded={open}
        aria-controls="fm-tool-panel"
        title={title}
        onBlur={() => {
          if (!host.matches(':hover')) host.removeAttribute('data-dismissed');
        }}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
      >
        <Box size={19} aria-hidden="true" />
      </Button>
      <section
        id="fm-tool-panel"
        aria-labelledby="fm-tools-title"
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            close();
          }
        }}
        className="absolute top-1/2 flex max-h-[80dvh] w-[min(256px,calc(100vw-64px))] -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-background text-sm shadow-surface"
      >
        <header className="flex shrink-0 items-center gap-1 border-b border-border py-2 pr-2 pl-4">
          <h2 id="fm-tools-title" className="flex-1 text-sm font-semibold tracking-tight">
            {title}
          </h2>
          {headers.map(({ id, label, zh, icon, open: action }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              onClick={action}
              aria-label={chinese && zh ? zh : label}
            >
              {icon}
            </Button>
          ))}
          <Button
            ref={closeButton}
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={chinese ? '关闭 Frametica 工具' : 'Close Frametica tools'}
            onClick={close}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </header>
        <div className="grid gap-0.5 overflow-auto p-1.5">
          {tools.length === 0 && (
            <p className="p-3 text-xs text-muted-foreground">{chinese ? '暂无可用工具' : 'No tools to display'}</p>
          )}
          {tools.map(({ id, label, zh, icon, open: action }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              className="fm-tool-action w-full justify-start gap-3 px-2.5"
              onClick={() => {
                close();
                action();
              }}
            >
              {icon}
              <span className="min-w-0 flex-1 text-left wrap-anywhere whitespace-normal">
                {chinese && zh ? zh : label}
              </span>
              <ChevronRight size={14} className="text-muted-foreground" aria-hidden="true" />
            </Button>
          ))}
        </div>
      </section>
    </>
  );
}

export const floatingTools = definePlugin({
  id: 'floating-tools',
  requires: [players, playerView, preferences, scriptInfo],
  provides: [toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const view = ctx.get(playerView);
    const settings = ctx.get(preferences);
    const site = ctx.get(scriptInfo).site;
    const registry = createToolsRegistry();
    ctx.provide(toolsPanel, registry);
    let mount: { surface: ReturnType<typeof createUiSurface>; host: HTMLElement; pageOnly: boolean } | undefined;

    function remove() {
      mount?.surface.dispose();
      mount = undefined;
    }
    function refresh() {
      const { dockSide } = settings.get().appearance;
      const pageOnly = !service.current();
      const pageTools = site === 'bilibili' && registry.get().some((widget) => widget.scope === 'page');
      if (
        dockSide === 'hidden' ||
        view.mode() !== 'normal' ||
        (!pageTools && (pageOnly || !registry.get().some(({ placement }) => !placement)))
      ) {
        remove();
        return;
      }
      if (mount?.pageOnly === pageOnly) {
        if (mount.host.dataset.side !== dockSide) mount.host.dataset.side = dockSide;
        return;
      }
      remove();
      const host = document.createElement('div');
      host.dataset.frameticaTools = '';
      host.dataset.side = dockSide;
      document.body.append(host);
      const surface = createUiSurface(host);
      mount = { surface, host, pageOnly };
      surface.render(<Dock host={host} registry={registry} settings={settings} pageOnly={pageOnly} />);
    }
    ctx.onDispose(service.watch(refresh));
    ctx.onDispose(view.watch(refresh));
    ctx.onDispose(registry.watch(refresh));
    ctx.onDispose(settings.watch(refresh));
    ctx.onDispose(remove);
    refresh();
  },
});
