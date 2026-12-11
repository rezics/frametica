import { players } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { observePlayer } from '../shared/video';

export const html5Player = definePlugin({
  id: 'html5-player',
  provides: [players],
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
  },
});
