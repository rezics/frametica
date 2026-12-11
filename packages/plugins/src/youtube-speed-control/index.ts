import { players, preferences, speedCommand, speedPresets } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { youtubeControls } from '../youtube-toolbar-slots';
import { createSpeedList } from './speed-list';

const nativeFooterHeight = 64;
const styles = `
#movie_player [data-frametica-speed-mode] { min-height: var(--frametica-speed-height, 0); }
#movie_player [data-frametica-speed-mode="advanced"] > [data-frametica-native-speed] { display: none !important; }
#movie_player .frametica-speed-list[hidden], #movie_player .frametica-speed-switch[hidden],
#movie_player .frametica-speed-toolbar > [hidden] { display: none !important; }
#movie_player .frametica-speed-switch { box-sizing: border-box; height: ${nativeFooterHeight}px; padding: 8px 12px; }
#movie_player .frametica-speed-switch button { box-sizing: border-box; display: flex; align-items: center;
  justify-content: space-between; gap: 16px; width: 100%; height: 48px; padding: 0 16px;
  border-radius: 24px; background: #ffffff1a; color: inherit; text-align: start;
  font: inherit; font-size: 14px; font-weight: 600; opacity: 1; }
#movie_player .frametica-speed-switch button:hover { background: #ffffff33; }
#movie_player .frametica-speed-switch .frametica-speed-arrow { flex: none; width: 8px; height: 8px;
  margin-inline-end: 3px; border: solid currentColor; border-width: 2px 2px 0 0; transform: rotate(45deg); }
#movie_player .frametica-speed-list button { min-width: 28px; width: auto;
  height: 28px; padding: 0 8px; color: inherit; background: transparent; border-radius: 5px; font: inherit; }
#movie_player .frametica-speed-list button:hover { background: #ffffff22; }
#movie_player .frametica-speed-list :focus-visible, #movie_player .frametica-speed-switch :focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
#movie_player .frametica-speed-list { box-sizing: border-box; padding: 3px 12px 7px; color: #fff; font: inherit; }
#movie_player .frametica-speed-list [role="status"]:not(:empty) { min-height: 1em; margin-top: 3px; color: #ffb4ab; }
#movie_player .frametica-speed-list ul { padding: 0; margin: 3px 0 6px; list-style: none;
  max-height: 116px; min-height: 30px; overflow: auto; scrollbar-width: thin; overscroll-behavior: contain; }
#movie_player .frametica-speed-list li { display: flex; align-items: center; gap: 3px; margin-bottom: 1px; }
#movie_player .frametica-speed-list .frametica-speed-select { flex: 1; text-align: start; }
#movie_player .frametica-speed-list .frametica-speed-select[aria-pressed="true"] { font-weight: 700; background: #ffffff30; }
#movie_player .frametica-speed-list .frametica-speed-remove { display: grid; place-items: center; }
#movie_player .frametica-speed-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
#movie_player .frametica-speed-toolbar .frametica-speed-add { display: grid; place-items: center; }
#movie_player .frametica-speed-toolbar form { width: 5.75em; }
#movie_player .frametica-speed-list input { box-sizing: border-box; min-width: 0; width: 100%; height: 28px; padding: 3px 7px;
  color: inherit; border: 1px solid #ffffff55; border-radius: 5px; background: transparent; font: inherit; appearance: textfield; }
#movie_player .frametica-speed-list input::-webkit-inner-spin-button { appearance: none; }
`;

export const youtubeSpeedControl = definePlugin({
  id: 'youtube-speed-control',
  requires: [players, preferences, speedCommand, speedPresets, youtubeControls],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const slots = ctx.get(youtubeControls);
    const apply = ctx.get(speedCommand);
    const presets = ctx.get(speedPresets);
    const footer = element('div');
    footer.className = 'frametica-speed-switch';
    const more = element('button', 'Advanced Mode');
    more.className = 'ytp-button';
    more.type = 'button';
    const arrow = element('span');
    arrow.className = 'frametica-speed-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    more.append(arrow);
    footer.append(more);
    let mode: 'native' | 'advanced' = settings.get().speedPanel;
    let active: { native: HTMLElement; shell: HTMLElement; popup: HTMLElement } | undefined;
    let preferred = mode;
    const list = createSpeedList(
      presets,
      (rate) => {
        const player = service.current();
        if (!player) throw new Error('The active player changed.');
        list.refresh(apply(player.id, rate));
      },
      () => {
        setMode('native');
        more.focus();
      },
    );
    const style = element('style', styles);
    document.head.append(style);

    function setMode(next: typeof mode) {
      if (!active) return;
      mode = next;
      if (mode === 'native') list.dismissEditor();
      footer.hidden = mode === 'advanced';
      list.panel.hidden = mode !== 'advanced';
      active.shell.dataset.frameticaSpeedMode = active.popup.dataset.frameticaSpeedMode = next;
      sizeShell();
    }

    function sizeShell() {
      if (!active) return;
      const contentHeight = Number.parseFloat(active.shell.style.height);
      const minimum = Number.isFinite(contentHeight)
        ? `${mode === 'native' ? contentHeight + nativeFooterHeight : Math.max(240, contentHeight)}px`
        : '';
      for (const node of [active.shell, active.popup]) {
        if (node.style.getPropertyValue('--frametica-speed-height') !== minimum) {
          if (minimum) node.style.setProperty('--frametica-speed-height', minimum);
          else node.style.removeProperty('--frametica-speed-height');
        }
      }
    }

    function restore() {
      if (!active) return;
      list.dismissEditor();
      footer.remove();
      list.panel.remove();
      active.native.removeAttribute('data-frametica-native-speed');
      for (const node of [active.shell, active.popup]) {
        node.removeAttribute('data-frametica-speed-mode');
        node.style.removeProperty('--frametica-speed-height');
      }
      active = undefined;
    }

    function mount() {
      const player = service.current();
      const native = player && slots.speedPane(player);
      const shell = native?.parentElement;
      const popup = player && slots.settings(player);
      if (!player || !native || !shell || !popup) {
        restore();
        return;
      }
      const defaultMode = settings.get().speedPanel;
      if (native !== active?.native || footer.parentElement !== shell || list.panel.parentElement !== shell) {
        restore();
        active = { native, shell, popup };
        native.dataset.frameticaNativeSpeed = '';
        native.after(footer, list.panel);
        preferred = defaultMode;
        setMode(defaultMode);
      } else if (preferred !== defaultMode) {
        preferred = defaultMode;
        setMode(defaultMode);
      } else {
        sizeShell();
      }
      if (mode === 'advanced') list.refresh(player.rate);
    }

    more.addEventListener('click', (event) => {
      event.stopPropagation();
      const player = service.current();
      if (!player) return;
      setMode('advanced');
      list.refresh(player.rate);
      list.focus();
    });
    const schedule = onNextFrame(mount, ctx.signal);
    observeDocument(schedule, ctx.signal, ['class', 'hidden', 'style', 'aria-controls', 'aria-expanded']);
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(presets.watch(schedule));
    ctx.onDispose(() => {
      restore();
      style.remove();
    });
    schedule();
  },
});
