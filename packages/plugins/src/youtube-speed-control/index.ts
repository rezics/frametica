import { players, preferences, speedCommand, speedPresets } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { youtubeControls } from '../youtube-toolbar-slots';
import { createNativeSpeedDisplay } from './native-display';
import { createSpeedList } from './speed-list';

const nativeFooterHeight = 64;
const styles = `
#movie_player [data-frametica-speed-mode] { min-height: var(--frametica-speed-height, 0);
  height: var(--frametica-speed-height, auto) !important; width: var(--frametica-speed-width, auto) !important; }
#movie_player [data-frametica-speed-motion] { transition: width 200ms ease, height 200ms ease; }
@media (prefers-reduced-motion: reduce) { #movie_player [data-frametica-speed-motion] { transition: none; } }
#movie_player [data-frametica-speed-mode="advanced"] > [data-frametica-native-speed] { display: none !important; }
#movie_player .frametica-speed-list[hidden], #movie_player .frametica-speed-switch[hidden],
#movie_player .frametica-speed-toolbar > [hidden] { display: none !important; }
#movie_player .frametica-speed-switch { box-sizing: border-box; height: ${nativeFooterHeight}px; padding: 8px 12px; }
#movie_player .frametica-speed-mode-button { box-sizing: border-box; display: flex; align-items: center;
  justify-content: space-between; gap: 16px; width: 100%; height: 48px; padding: 0 16px;
  border-radius: 24px; background: #ffffff1a; color: inherit; text-align: start;
  font: inherit; font-size: 14px; font-weight: 600; opacity: 1; }
#movie_player .frametica-speed-mode-button[data-direction="back"] { justify-content: flex-start; }
#movie_player .frametica-speed-mode-button:hover { background: #ffffff33; }
#movie_player .frametica-speed-arrow { flex: none; width: 8px; height: 8px;
  margin-inline-end: 3px; border: solid currentColor; border-width: 2px 2px 0 0; transform: rotate(45deg); }
#movie_player [data-direction="back"] .frametica-speed-arrow { transform: rotate(225deg); }
#movie_player .frametica-speed-list button:not(.frametica-speed-mode-button) { min-width: 36px; width: auto;
  height: 36px; padding: 0 12px; color: inherit; background: #ffffff1a; border-radius: 18px; font: inherit;
  font-size: 14px; opacity: 1; }
#movie_player .frametica-speed-list button:not(.frametica-speed-mode-button):hover { background: #ffffff33; }
#movie_player .frametica-speed-list :focus-visible, #movie_player .frametica-speed-switch :focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
#movie_player .frametica-speed-list { box-sizing: border-box; padding: 8px 12px 12px; color: #fff; font: inherit; }
#movie_player .frametica-speed-list [role="status"]:not(:empty) { min-height: 1em; margin-top: 3px; color: #ffb4ab; }
#movie_player .frametica-speed-list ul { padding: 0; margin: 6px 0; list-style: none;
  max-height: max(42px, calc(var(--frametica-speed-height, 300px) - 148px)); min-height: 36px;
  overflow: auto; scrollbar-width: thin; overscroll-behavior: contain; }
#movie_player .frametica-speed-list li { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
#movie_player .frametica-speed-list .frametica-speed-select { flex: 1; text-align: start; }
#movie_player .frametica-speed-list .frametica-speed-select[aria-pressed="true"] { font-weight: 700; background: #ffffff30; }
#movie_player .frametica-speed-list .frametica-speed-remove { display: grid; place-items: center; }
#movie_player .frametica-speed-toolbar { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 8px; }
#movie_player .frametica-speed-toolbar .frametica-speed-add { display: grid; place-items: center; }
#movie_player .frametica-speed-toolbar form { width: 5.75em; }
#movie_player .frametica-speed-list input { box-sizing: border-box; min-width: 0; width: 100%; height: 36px; padding: 3px 10px;
  color: inherit; border: 1px solid #ffffff55; border-radius: 18px; background: #ffffff1a; font: inherit; appearance: textfield; }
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
    const nativeDisplay = createNativeSpeedDisplay();
    const footer = element('div');
    footer.className = 'frametica-speed-switch';
    const defaultPanel = (): 'native' | 'advanced' =>
      settings.options('playback-speed').speedPanel === 'advanced' ? 'advanced' : 'native';
    let mode = defaultPanel();
    let active:
      | { native: HTMLElement; shell: HTMLElement; popup: HTMLElement; width: number; height: number }
      | undefined;
    let preferred = mode;
    let returningFrom: HTMLElement | undefined;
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
    const { more } = list;
    footer.append(more);
    const localize = () => list.setLanguage(settings.get().appearance.language);
    localize();
    ctx.onDispose(settings.watch(localize));
    const style = element('style', styles);
    document.head.append(style);

    function setMode(next: typeof mode, animate = true) {
      if (!active) return;
      if (animate && mode !== next) {
        active.shell.dataset.frameticaSpeedMotion = '';
        active.popup.dataset.frameticaSpeedMotion = '';
      }
      mode = next;
      if (mode === 'native') list.dismissEditor();
      footer.hidden = mode === 'advanced';
      list.panel.hidden = mode !== 'advanced';
      active.shell.dataset.frameticaSpeedMode = active.popup.dataset.frameticaSpeedMode = next;
      sizeShell();
      const player = service.current();
      if (player && next === 'native') nativeDisplay.syncPane(active.native, player.rate);
    }

    function sizeShell() {
      if (!active) return;
      const nativeHeight = (Number.parseFloat(active.shell.style.height) || active.height) + nativeFooterHeight;
      const nativeWidth = Number.parseFloat(active.shell.style.width) || active.width;
      const height =
        mode === 'native'
          ? nativeHeight
          : Math.min(Math.max(nativeHeight + 74, 288), Math.max(nativeHeight + 24, window.innerHeight - 100));
      const width = mode === 'native' ? nativeWidth : Math.max(nativeWidth - 56, Math.min(240, nativeWidth));
      for (const node of [active.shell, active.popup]) {
        for (const [name, value] of [
          ['--frametica-speed-height', `${height}px`],
          ['--frametica-speed-width', `${width}px`],
        ] as const) {
          if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
        }
      }
    }

    function restore() {
      if (!active) return;
      list.dismissEditor();
      nativeDisplay.releaseRange();
      footer.remove();
      list.panel.remove();
      active.native.removeAttribute('data-frametica-native-speed');
      for (const node of [active.shell, active.popup]) {
        node.removeAttribute('data-frametica-speed-mode');
        node.removeAttribute('data-frametica-speed-motion');
        node.style.removeProperty('--frametica-speed-height');
        node.style.removeProperty('--frametica-speed-width');
      }
      active = undefined;
    }

    function mount() {
      const player = service.current();
      const native = player && slots.speedPane(player);
      const shell = native?.parentElement;
      const popup = player && slots.settings(player);
      if (player && popup) nativeDisplay.syncSummary(popup, player.rate);
      if (!native) returningFrom = undefined;
      if (native && native === returningFrom) return;
      if (!player || !native || !shell || !popup) {
        restore();
        return;
      }
      const defaultMode = defaultPanel();
      if (native !== active?.native || footer.parentElement !== shell || list.panel.parentElement !== shell) {
        restore();
        active = {
          native,
          shell,
          popup,
          width: popup.getBoundingClientRect().width,
          height: shell.getBoundingClientRect().height,
        };
        native.dataset.frameticaNativeSpeed = '';
        native.after(footer, list.panel);
        nativeDisplay.learn(shell);
        preferred = defaultMode;
        setMode(defaultMode, false);
      } else if (preferred !== defaultMode) {
        preferred = defaultMode;
        setMode(defaultMode);
      } else {
        sizeShell();
      }
      if (mode === 'advanced') list.refresh(player.rate);
      else nativeDisplay.syncPane(native, player.rate);
    }

    document.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const back = target.closest('.ytp-panel-back-button');
        if (back && active?.shell.contains(back)) {
          // Release both boxes before YouTube measures the settings page with its own layout.
          returningFrom = active.native;
          restore();
          return;
        }
        const entry = target.closest('.ytp-menuitem');
        if (returningFrom && entry && nativeDisplay.isEntry(entry)) returningFrom = undefined;
      },
      { signal: ctx.signal, capture: true },
    );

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
      nativeDisplay.releaseRow();
      style.remove();
    });
    schedule();
  },
});
