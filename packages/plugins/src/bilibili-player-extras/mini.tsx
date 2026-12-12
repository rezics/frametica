import { players, playerView, shortcuts } from '@frametica/contracts';
import { toolsPanel } from '@frametica/ui/tools';
import { PictureInPicture } from 'lucide-react';
import { choice, defineFeature, numberField, stylesheet, toggle, watchPlayer } from '../sdk';
import { onNextFrame } from '../shared/dom';
import { createBar, createPlaceholder, headerHeight } from './mini-bar';
import type { Position } from './mini-bar';
import { acceptingInput } from './shortcuts';

const rules = `
  [data-frametica-mini-hidden][data-screen="mini"] { visibility:hidden !important; pointer-events:none !important; }
  html:has([data-frametica-mini-player]) [data-frametica-toolbar="floating"],
  [data-frametica-mini-player] [data-frametica-toolbar="native"] { display:none !important; }
  [data-frametica-mini-player] {
    position:fixed !important; z-index:2147482010 !important;
    top:var(--fm-mini-top) !important; left:var(--fm-mini-left) !important;
    bottom:auto !important; right:auto !important;
    width:var(--fm-mini-width) !important; height:var(--fm-mini-height) !important;
    max-height:none !important; max-width:none !important; min-width:0 !important; min-height:0 !important;
    margin:0 !important; padding:0 !important; box-sizing:border-box !important; overflow:hidden !important;
    transform:none !important; translate:none !important; transition:none !important;
    background:#000 !important; border-radius:0 0 10px 10px !important; box-shadow:0 10px 34px #0004 !important;
  }
  [data-frametica-mini-player] :is(.bpx-player-primary-area,.bpx-player-video-area,.bpx-player-video-wrap,.bilibili-player-video-wrap,video,bwp-video) {
    min-height:0 !important; min-width:0 !important; width:100% !important; height:100% !important; object-fit:contain !important;
  }
  [data-frametica-mini-player] :is(.bpx-player-mini-close,.bpx-player-sending-area,.bpx-player-top-wrap) {display:none !important;}
  [data-frametica-mini-player]:not([data-screen="mini"]) :is(.bpx-player-ctrl-quality,.bpx-player-ctrl-playbackrate,.bpx-player-ctrl-setting,.bpx-player-ctrl-wide,.bpx-player-ctrl-subtitle,.bpx-player-ctrl-pip) {display:none !important;}
`;

// Leave the media in its original DOM. Bilibili can turn its own container into a mini
// player at any time, so both modes share a single frame and never copy or reparent the video.
export const miniPlayer = defineFeature({
  id: 'bilibili-mini-player',
  icon: 'mini',
  hosts: ['www.bilibili.com'],
  group: 'playback',
  label: 'Mini player',
  description: 'Keep watching while scrolling. Drag the title bar or use the arrow keys. Alt+M toggles the window.',
  zh: { label: '迷你播放器', description: '滚过播放器后悬浮播放。可拖动标题栏或使用方向键移动，Alt+M 切换迷你窗口。' },
  permissions: ['player.read', 'page.style', 'page.modify'],
  localized: true,
  requires: [players, playerView, toolsPanel, shortcuts],
  settings: {
    automatic: toggle('Float automatically when scrolling past the player', '滚过播放器时自动悬浮'),
    width: numberField('Window width (px)', '窗口宽度（像素）', 400, 240, 720, 10),
    corner: choice('Initial corner', '初始位置', [
      ['right', 'Bottom right', '右下角'],
      ['left', 'Bottom left', '左下角'],
    ]),
  },
  activate(ctx, options, zh) {
    const view = ctx.get(playerView);
    let session: { available: () => boolean; toggle: () => void } | undefined;
    const toggleMini = () => session?.toggle();
    stylesheet(ctx.signal, rules);
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'bilibili-mini-player',
        label: 'Mini player',
        zh: '迷你播放器',
        icon: <PictureInPicture size={17} aria-hidden="true" />,
        open: toggleMini,
      }),
    );
    ctx.onDispose(
      ctx.get(shortcuts).register({
        id: 'bilibili.toggle-mini',
        label: 'Toggle mini player',
        zh: '切换迷你播放器',
        defaults: ['Alt+m'],
        when: () => !acceptingInput() && Boolean(session?.available()),
        run: toggleMini,
      }),
    );
    watchPlayer(ctx, ({ root, element }, signal) => {
      const container =
        element.closest<HTMLElement>('.bpx-player-container') ??
        root.querySelector<HTMLElement>('.bpx-player-container') ??
        root;
      let manual = false;
      let dismissed = false;
      let spacer: HTMLElement | undefined;
      let disposePlaceholder: (() => void) | undefined;
      let bar: ReturnType<typeof createBar> | undefined;
      let moved: Position | undefined;
      let position: Position = { x: 0, y: 0 };

      const available = () =>
        !signal.aborted &&
        container.isConnected &&
        document.pictureInPictureElement !== element &&
        ['normal', 'theater'].includes(view.mode());

      function place() {
        if (!bar) return;
        const edge = 12;
        const width = Math.floor(
          Math.max(
            1,
            Math.min(options.width, innerWidth - 2 * edge, ((innerHeight - 2 * edge - headerHeight) * 16) / 9),
          ),
        );
        const height = Math.round((width * 9) / 16);
        const maxX = innerWidth - edge - width;
        const maxY = innerHeight - edge - headerHeight - height;
        const x = Math.round(Math.max(edge, Math.min(maxX, moved?.x ?? (options.corner === 'left' ? edge : maxX))));
        const y = Math.round(Math.max(edge, Math.min(maxY, moved?.y ?? maxY)));
        position = { x, y };
        bar.position(x, y, width);
        container.style.setProperty('--fm-mini-top', y + headerHeight + 'px');
        container.style.setProperty('--fm-mini-left', x + 'px');
        container.style.setProperty('--fm-mini-width', width + 'px');
        container.style.setProperty('--fm-mini-height', height + 'px');
      }
      function close() {
        if (!bar) return;
        bar.dispose();
        bar = undefined;
        container.removeAttribute('data-frametica-mini-player');
        for (const name of ['top', 'left', 'width', 'height']) container.style.removeProperty('--fm-mini-' + name);
        disposePlaceholder?.();
        disposePlaceholder = undefined;
        spacer?.remove();
        spacer = undefined;
      }
      function hide() {
        manual = false;
        dismissed = true;
        schedule();
      }
      function restore() {
        hide();
        queueMicrotask(() => {
          if (signal.aborted) return;
          close();
          root.scrollIntoView({ block: 'center', behavior: 'instant' });
          root
            .querySelector<HTMLElement>('.bpx-player-ctrl-play,.bilibili-player-video-btn-start')
            ?.focus({ preventScroll: true });
        });
      }
      function open() {
        const rect = container.getBoundingClientRect();
        container.removeAttribute('data-frametica-mini-hidden');
        container.dataset.frameticaMiniPlayer = '';
        // Hosts with no sized outer wrapper need a placeholder to prevent collapsing the page.
        if (manual || container === root || root.getBoundingClientRect().height < 1) {
          spacer = document.createElement('div');
          spacer.dataset.frameticaMiniSpace = '';
          spacer.style.position = 'relative';
          spacer.style.height = (container !== root ? root.clientHeight || rect.height : rect.height) + 'px';
          container.before(spacer);
          if (manual) disposePlaceholder = createPlaceholder(spacer, restore, zh);
          else spacer.setAttribute('aria-hidden', 'true');
        }
        bar = createBar(
          {
            move(dx, dy) {
              moved = { x: position.x + dx, y: position.y + dy };
              place();
            },
            reset() {
              moved = undefined;
              place();
            },
            restore,
            dismiss: hide,
          },
          zh,
          manual,
        );
        place();
      }
      function refresh() {
        if (!available()) {
          manual = false;
          close();
          container.removeAttribute('data-frametica-mini-hidden');
          return;
        }
        const anchor = spacer ?? root;
        const native = container.dataset.screen === 'mini';
        const rect = anchor.getBoundingClientRect();
        const past = rect.height > 0 && rect.bottom <= 0;
        if (!past && !native) dismissed = false;
        const wantsWindow = manual || (options.automatic && !dismissed && (native || past));
        if (!wantsWindow) {
          if (bar) close();
          // Suppress only the native mini state, never its ordinary, wide or fullscreen layouts.
          container.toggleAttribute('data-frametica-mini-hidden', native && (dismissed || !options.automatic));
          return;
        }
        if (!bar) open();
      }
      const schedule = onNextFrame(refresh, signal);
      session = {
        available,
        toggle() {
          if (!available()) return;
          if (bar) restore();
          else {
            manual = true;
            dismissed = false;
            refresh();
          }
        },
      };
      const screen = new MutationObserver(schedule);
      screen.observe(container, { attributes: true, attributeFilter: ['data-screen'] });
      const layout = new ResizeObserver(schedule);
      layout.observe(root);
      const unwatch = view.watch(schedule);
      window.addEventListener('scroll', schedule, { signal, capture: true, passive: true });
      window.addEventListener(
        'resize',
        () => {
          place();
          schedule();
        },
        { signal },
      );
      document.addEventListener('fullscreenchange', schedule, { signal });
      element.addEventListener('enterpictureinpicture', schedule, { signal });
      element.addEventListener('leavepictureinpicture', schedule, { signal });
      signal.addEventListener(
        'abort',
        () => {
          session = undefined;
          screen.disconnect();
          layout.disconnect();
          unwatch();
          close();
          container.removeAttribute('data-frametica-mini-hidden');
        },
        { once: true },
      );
      refresh();
    });
  },
});
