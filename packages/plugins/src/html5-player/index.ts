import { players, playerView } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import { observePlayer } from '../shared/video';

export const html5Player = definePlugin({
  id: 'html5-player',
  provides: [players, playerView],
  activate(ctx) {
    let preferred: HTMLVideoElement | undefined;
    function area(video: HTMLVideoElement) {
      if (!video.isConnected || !video.getClientRects().length) return 0;
      const rect = video.getBoundingClientRect();
      return rect.width * rect.height;
    }

    const service = observePlayer(() => {
      let video = preferred && area(preferred) > 0 ? preferred : undefined;
      if (!video) {
        let largest = 0;
        for (const candidate of document.querySelectorAll('video')) {
          const size = area(candidate);
          if (size > largest) {
            video = candidate;
            largest = size;
          }
        }
      }
      if (!video) return undefined;
      return {
        video,
        root: video.parentElement ?? video,
        mediaId: video.currentSrc || video.src,
      };
    }, ctx.signal);
    const focus = (event: Event) => {
      if (event.target instanceof HTMLVideoElement) {
        preferred = event.target;
        service.schedule();
      }
    };
    document.addEventListener('pointerdown', focus, { capture: true, signal: ctx.signal });
    document.addEventListener('play', focus, { capture: true, signal: ctx.signal });
    ctx.provide(players, service);
    const changed = notifications();
    document.addEventListener('fullscreenchange', changed.emit, { signal: ctx.signal });
    let expanded: HTMLElement | undefined;
    const style = document.createElement('style');
    style.textContent = `
      video[data-frametica-expanded] {
        position:fixed!important;inset:0!important;z-index:2147482999!important;
        margin:0!important;width:100vw!important;height:100dvh!important;
        max-height:none!important;max-width:none!important;background:black!important;object-fit:contain!important;
      }
      html:has(video[data-frametica-expanded]){overflow:hidden!important}
    `;
    const exit = () => {
      if (!expanded) return;
      expanded.removeAttribute('data-frametica-expanded');
      expanded = undefined;
      style.remove();
      changed.emit();
    };
    ctx.onDispose(exit);
    ctx.onDispose(
      service.watch(() => {
        if (service.current()?.element !== expanded) exit();
      }),
    );
    ctx.provide(playerView, {
      watch: changed.watch,
      mode: () => (document.fullscreenElement ? 'fullscreen' : expanded ? 'web-fullscreen' : 'normal'),
      setWebFullscreen(active) {
        if (!active) return exit();
        expanded = service.current()?.element;
        if (!expanded) return;
        document.head.append(style);
        expanded.dataset.frameticaExpanded = '';
        changed.emit();
      },
    });
  },
});
