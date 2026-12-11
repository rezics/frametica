import { navigation, players } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { observePlayer } from '../shared/video';

export const youtubePlayer = definePlugin({
  id: 'youtube-player',
  requires: [navigation],
  provides: [players],
  activate(ctx) {
    const page = ctx.get(navigation);
    const service = observePlayer(() => {
      const mediaId = page.mediaId();
      const root = document.querySelector<HTMLElement>('#movie_player');
      const video = root?.querySelector<HTMLVideoElement>('video.html5-main-video, video');
      if (!mediaId || !root || !video) return undefined;
      return {
        mediaId,
        root,
        video,
        linkAt(time) {
          const url = new URL('/watch', location.origin);
          url.searchParams.set('v', mediaId);
          url.searchParams.set('t', `${Math.floor(time)}s`);
          return url;
        },
      };
    }, ctx.signal);
    ctx.onDispose(page.watch(service.schedule));
    ctx.provide(players, service);
  },
});
