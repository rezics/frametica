import { players, playerView, toolsPanel } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element } from '../shared/dom';
import { icon } from '../shared/icons';

const styles = `
  :host { all: initial; position: fixed; right: 0; top: 50%; width: 40px; height: 40px; transform: translateY(-50%);
    z-index: 9999; color-scheme: light dark; font: 500 13px/1.4 system-ui, sans-serif; color: var(--yt-spec-text-primary, CanvasText); }
  :host(:not([data-open])) { overflow: clip; pointer-events: none; }
  [hidden] { display: none !important; }
  button { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    border: 1px solid var(--yt-spec-10-percent-layer, #8885); border-radius: 20px; padding: 6px 10px;
    color: inherit; background: var(--yt-spec-badge-chip-background, Canvas); cursor: pointer; font: inherit; }
  button:hover:not(:disabled) { background: var(--yt-spec-touch-response, #8884); }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  button:disabled { opacity: .55; cursor: default; }
  #trigger { position: absolute; right: 0; width: 40px; height: 40px; padding: 0; pointer-events: auto;
    transform: translateX(50%); transition: transform 150ms ease-out; background: var(--yt-spec-base-background, Canvas); }
  :host(:hover) #trigger, :host(:focus-within) #trigger, :host([data-open]) #trigger { transform: translateX(0); }
  #trigger > svg { transform: scaleX(-1); }
  @media (prefers-reduced-motion: reduce) { #trigger { transition: none; } }
  .panel { position: absolute; top: 50%; right: 48px; transform: translateY(-50%); box-sizing: border-box;
    width: min(300px, calc(100vw - 68px)); max-height: 80vh; overflow: auto; border-radius: 14px;
    background: var(--yt-spec-base-background, Canvas); border: 1px solid var(--yt-spec-10-percent-layer, #8885);
    box-shadow: 0 10px 24px #0004; padding: 12px; }
  header, .tool-heading, .tool-actions { display: flex; align-items: center; gap: 8px; }
  header { justify-content: space-between; }
  header button { padding: 5px; }
  h2, h3, p { margin: 0; }
  h2 { font-size: 15px; }
  h3 { font-size: 13px; }
  article { display: grid; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--yt-spec-10-percent-layer, #8885); }
  img { width: 100%; aspect-ratio: 16 / 9; object-fit: contain; border-radius: 8px; }
  .tool-status { color: var(--yt-spec-text-secondary, inherit); font-size: 12px; }
  .tool-status:empty { display: none; }
`;

export const floatingTools = definePlugin({
  id: 'floating-tools',
  requires: [players, playerView],
  provides: [toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const view = ctx.get(playerView);
    const host = element('div');
    host.dataset.frameticaTools = '';
    const root = host.attachShadow({ mode: 'open' });
    const trigger = element('button');
    trigger.id = 'trigger';
    trigger.type = 'button';
    trigger.setAttribute('aria-label', 'Frametica tools');
    trigger.setAttribute('aria-controls', 'frametica-tools-panel');
    trigger.title = 'Frametica tools';
    trigger.append(icon('panel-left-open', 21));
    const panel = element('section');
    panel.id = 'frametica-tools-panel';
    panel.className = 'panel';
    panel.setAttribute('aria-labelledby', 'frametica-tools-title');
    const header = element('header');
    const title = element('h2', 'Frametica tools');
    title.id = 'frametica-tools-title';
    const close = element('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close Frametica tools');
    close.append(icon('x', 16));
    header.append(title, close);
    const widgets = element('div');
    panel.append(header, widgets);
    root.append(element('style', styles), trigger, panel);

    function show(open: boolean, restoreFocus = false) {
      panel.hidden = !open;
      host.toggleAttribute('data-open', open);
      trigger.setAttribute('aria-expanded', String(open));
      if (open) close.focus({ preventScroll: true });
      else if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    show(false);
    function refresh() {
      if (!service.current() || view.mode() !== 'normal') {
        if (host.isConnected) {
          show(false);
          host.remove();
        }
        return;
      }
      if (!host.isConnected) document.body.append(host);
    }

    const registrations = new Map<string, () => void>();
    ctx.provide(toolsPanel, {
      add(widget) {
        if (registrations.has(widget.id)) throw new Error(`Duplicate tool widget ${widget.id}`);
        const article = element('article');
        const controller = new AbortController();
        const remove = () => {
          controller.abort();
          article.remove();
          registrations.delete(widget.id);
        };
        registrations.set(widget.id, remove);
        try {
          widget.mount(article, controller.signal);
          widgets.append(article);
        } catch (error) {
          remove();
          throw error;
        }
        return remove;
      },
    });
    trigger.addEventListener('click', () => show(panel.hidden));
    close.addEventListener('click', () => show(false, true));
    root.addEventListener('keydown', (event) => {
      if (event instanceof KeyboardEvent && event.key === 'Escape' && !panel.hidden) show(false, true);
      event.stopPropagation();
    });
    root.addEventListener('keyup', (event) => event.stopPropagation());
    document.addEventListener('pointerdown', (event) => {
      if (!panel.hidden && !event.composedPath().includes(host)) show(false);
    }, { signal: ctx.signal, capture: true });
    ctx.onDispose(view.watch(refresh));
    ctx.onDispose(service.watch(refresh));
    ctx.onDispose(() => { for (const remove of registrations.values()) remove(); host.remove(); });
    refresh();
  },
});
