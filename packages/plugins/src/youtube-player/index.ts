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
      return mediaId && root && video ? { mediaId, root, video } : undefined;
    }, ctx.signal);
    ctx.onDispose(page.watch(service.schedule));
    ctx.provide(players, service);
  },
});
