import { players, playerView } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { createUiSurface } from '@frametica/ui/surface';
import { createToolsRegistry, toolsPanel } from '@frametica/ui/tools';
import { Box, ChevronLeft, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

function Dock({ host, registry }: { host: HTMLElement; registry: ReturnType<typeof createToolsRegistry> }) {
  const [open, setOpen] = useState(false);
  const widgets = useSyncExternalStore(registry.watch, registry.get);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const reenter = () => host.removeAttribute('data-dismissed');
    host.addEventListener('pointerenter', reenter);
    return () => host.removeEventListener('pointerenter', reenter);
  }, [host]);

  useEffect(() => {
    host.toggleAttribute('data-open', open);
    if (!open) return;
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
  }, [host, open]);

  function close() {
    host.setAttribute('data-dismissed', '');
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        size="icon"
        className="fm-tools-trigger size-10 rounded-l-full rounded-r-none"
        aria-label="Frametica tools"
        aria-expanded={open}
        aria-controls="fm-tool-panel"
        title="Frametica tools"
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
        className="absolute top-1/2 right-12 flex max-h-[80dvh] w-[min(252px,calc(100vw-64px))] -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-background text-sm shadow-surface"
      >
        <header className="flex shrink-0 items-center gap-1.5 border-b border-border px-3 py-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Box size={16} aria-hidden="true" />
          </span>
          <h2 id="fm-tools-title" className="ml-1 flex-1 text-sm font-semibold">
            Frametica tools
          </h2>
          {widgets
            .filter(({ placement }) => placement === 'header')
            .map(({ id, label, icon, open: action }) => (
              <Button
                key={id}
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={action}
                aria-label={label}
                title={label}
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
            aria-label="Close Frametica tools"
            onClick={close}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </header>
        <div className="grid gap-1.5 overflow-auto p-2">
          {widgets
            .filter(({ placement }) => !placement)
            .map(({ id, label, icon, open: action }) => (
              <Button
                key={id}
                type="button"
                variant="ghost"
                className="h-10 w-full justify-start px-2.5"
                onClick={() => {
                  close();
                  action();
                }}
              >
                {icon}
                <span className="flex-1 text-left">{label}</span>
                <ChevronLeft size={14} className="text-muted-foreground" aria-hidden="true" />
              </Button>
            ))}
        </div>
      </section>
    </>
  );
}

export const floatingTools = definePlugin({
  id: 'floating-tools',
  requires: [players, playerView],
  provides: [toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const view = ctx.get(playerView);
    const registry = createToolsRegistry();
    ctx.provide(toolsPanel, registry);
    let surface: ReturnType<typeof createUiSurface> | undefined;

    function remove() {
      surface?.dispose();
      surface = undefined;
    }
    function refresh() {
      if (!service.current() || view.mode() !== 'normal') {
        remove();
        return;
      }
      if (surface) return;
      const host = document.createElement('div');
      host.dataset.frameticaTools = '';
      document.body.append(host);
      surface = createUiSurface(host);
      surface.render(<Dock host={host} registry={registry} />);
    }
    ctx.onDispose(service.watch(refresh));
    ctx.onDispose(view.watch(refresh));
    ctx.onDispose(remove);
    refresh();
  },
});
