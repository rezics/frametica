import { navigation, players, playerView, thumbnailProvider, toolbar } from '@frametica/contracts';
import type { PlayerViewMode } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import { element, onNextFrame } from '../shared/dom';
import { observePlayer } from '../shared/video';
import type { PlaybackElement } from '../shared/video';
import { currentRoute, pageWindow, resolveMedia, timedLink } from './media';

function videoElement(root: HTMLElement): PlaybackElement | undefined {
  const wrap = root.querySelector('.bpx-player-video-wrap, .bilibili-player-video') ?? root;
  const standard = wrap.querySelector('video');
  if (standard) return standard;
  const bwp = wrap.querySelector<PlaybackElement>('bwp-video');
  const inner = bwp?.shadowRoot?.querySelector('video');
  if (inner) return inner;
  if (bwp && Number.isFinite(bwp.currentTime) && Number.isFinite(bwp.playbackRate)) return bwp;
}

function target() {
  const route = currentRoute();
  if (!route) return;
  const root = route.live
    ? document.querySelector<HTMLElement>('#live-player, #player-ctnr, .live-player-mounter, .web-player-module')
    : document.querySelector<HTMLElement>('#bilibili-player, .bpx-player-container, .bilibili-player');
  if (!root) return;
  const video = videoElement(root);
  if (!video) return;
  return {
    root,
    video,
    mediaId: route.mediaId,
    linkAt: route.live ? undefined : (time: number) => timedLink(route, time),
    setSiteRate(rate: number) {
      try {
        pageWindow().player?.setPlaybackRate?.(rate);
      } catch {
        // The media element can still accept rates the site menu does not list.
      }
    },
  };
}

const styles = `
  html[data-frametica-scroll-lock], html[data-frametica-scroll-lock] body { overflow: hidden !important; }
  [data-frametica-web-fullscreen] {
    position: fixed !important; inset: 0 !important; z-index: 2147483000 !important;
    width: 100vw !important; height: 100dvh !important; max-width: none !important; max-height: none !important;
    margin: 0 !important; padding: 0 !important; background: #000 !important;
  }
  [data-frametica-web-fullscreen] :is(.bpx-player-container,video,bwp-video) {
    width: 100% !important; height: 100% !important; object-fit: contain !important;
  }
`;

export const bilibiliPlayer = definePlugin({
  id: 'bilibili-player',
  provides: [players, navigation, playerView, thumbnailProvider],
  activate(ctx) {
    const { signal } = ctx;
    const service = observePlayer(target, signal);
    const routeChanges = notifications();
    const viewChanges = notifications();
    const mediaId = () => currentRoute()?.mediaId;
    let previousId = mediaId();
    let fallback: HTMLElement | undefined;
    const style = element('style', styles);
    document.head.append(style);

    function mode(): PlayerViewMode {
      const root = service.current()?.root;
      const container = root?.matches('.bpx-player-container')
        ? root
        : root?.querySelector<HTMLElement>('.bpx-player-container');
      const screen = container?.dataset.screen;
      if (document.fullscreenElement || screen === 'full') return 'fullscreen';
      if (fallback || screen === 'web' || root?.classList.contains('mode-webscreen')) return 'web-fullscreen';
      if (screen === 'wide' || root?.classList.contains('mode-widescreen')) return 'theater';
      return 'normal';
    }
    let previousMode = mode();
    function exitFallback() {
      if (!fallback) return;
      fallback.removeAttribute('data-frametica-web-fullscreen');
      document.documentElement.removeAttribute('data-frametica-scroll-lock');
      fallback = undefined;
      window.dispatchEvent(new Event('resize'));
    }
    function refresh() {
      const id = mediaId();
      if (id !== previousId) {
        previousId = id;
        exitFallback();
        routeChanges.emit();
        service.schedule();
      }
      if (fallback && (fallback !== service.current()?.root || document.fullscreenElement)) exitFallback();
      const state = mode();
      if (state !== previousMode) {
        previousMode = state;
        viewChanges.emit();
      }
    }
    function setWebFullscreen(active: boolean) {
      const root = service.current()?.root;
      if (!root || mode() === 'fullscreen' || (mode() === 'web-fullscreen') === active) return;
      const button = root.querySelector<HTMLElement>('.bpx-player-ctrl-web, .bilibili-player-video-web-fullscreen');
      if (fallback) exitFallback();
      else if (button) button.click();
      else if (active) {
        root.dataset.frameticaWebFullscreen = '';
        document.documentElement.dataset.frameticaScrollLock = '';
        fallback = root;
        window.dispatchEvent(new Event('resize'));
      }
      refresh();
    }
    const schedule = onNextFrame(refresh, signal);
    // Watch the screen flags only. Danmaku and live chat continuously mutate unrelated descendants.
    const screenObserver = new MutationObserver(schedule);
    function watchMode() {
      screenObserver.disconnect();
      const root = service.current()?.root;
      if (root) {
        const flags = { attributes: true, attributeFilter: ['data-screen', 'class'] };
        screenObserver.observe(root, flags);
        const container = root.querySelector('.bpx-player-container');
        if (container) screenObserver.observe(container, flags);
      }
      schedule();
    }
    watchMode();
    document.addEventListener('fullscreenchange', schedule, { signal });
    window.addEventListener('popstate', schedule, { signal });
    const entries = (window as Window & { navigation?: EventTarget }).navigation;
    if (entries) entries.addEventListener('currententrychange', schedule, { signal });
    else {
      // Older browsers omit pushState notifications. Avoid replacing site-owned History methods.
      let href = location.href;
      const timer = window.setInterval(() => {
        if (href === location.href) return;
        href = location.href;
        schedule();
      }, 500);
      ctx.onDispose(() => window.clearInterval(timer));
    }
    ctx.onDispose(service.watch(watchMode));
    ctx.onDispose(() => {
      screenObserver.disconnect();
      exitFallback();
      style.remove();
    });
    ctx.provide(players, service);
    ctx.provide(navigation, { mediaId, watch: routeChanges.watch });
    ctx.provide(playerView, { mode, setWebFullscreen, watch: viewChanges.watch });
    ctx.provide(thumbnailProvider, {
      async resolve(id, signal) {
        return (await resolveMedia({ mediaId: id }, signal, 'cover')).cover;
      },
    });
  },
});

export const bilibiliToolbar = definePlugin({
  id: 'bilibili-toolbar',
  requires: [toolbar, players],
  activate(ctx) {
    const style = element(
      'style',
      `
      [data-frametica-slot="bilibili-controls"], [data-frametica-slot="bilibili-speed"] {
        --fm-foreground: #fff; --fm-background: #202124; --fm-accent: #ffffff29; --fm-border: #ffffff50;
        --fm-focus: #fff; align-self: center; flex-shrink: 0;
      }
      [data-frametica-compact-player] [data-frametica-slot="bilibili-speed"] { display: none !important; }
    `,
    );
    document.head.append(style);
    ctx.onDispose(() => style.remove());

    // Bilibili keeps its own speed menu. Preserve space for native controls and the capture button on narrow players.
    const service = ctx.get(players);
    let watched: HTMLElement | undefined;
    const sizes = new ResizeObserver(([entry]) => {
      if (entry && entry.target === watched)
        watched.toggleAttribute('data-frametica-compact-player', entry.contentRect.width < 920);
    });
    function observeSize() {
      const root = service.current()?.root;
      if (root === watched) return;
      sizes.disconnect();
      watched?.removeAttribute('data-frametica-compact-player');
      watched = root;
      if (root) sizes.observe(root);
    }
    ctx.onDispose(service.watch(observeSize));
    ctx.onDispose(() => {
      sizes.disconnect();
      watched?.removeAttribute('data-frametica-compact-player');
    });
    observeSize();
    ctx.onDispose(
      ctx.get(toolbar).addSurfaceProvider(({ root }) => {
        const container = root.querySelector<HTMLElement>(
          '.bpx-player-control-bottom-left, .bilibili-player-video-control-bottom-left',
        );
        if (!container) return [];
        return [
          {
            id: 'bilibili',
            kind: 'native',
            slots: [
              {
                id: 'bilibili-controls',
                roles: ['capture', 'utility'],
                layout: { edge: 'bottom', orientation: 'horizontal', align: 'start' },
                container,
              },
              {
                id: 'bilibili-speed',
                roles: ['playback'],
                layout: { edge: 'bottom', orientation: 'horizontal', align: 'start' },
                container,
              },
            ],
          },
        ];
      }),
    );
  },
});
