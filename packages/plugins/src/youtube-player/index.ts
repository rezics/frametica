import { navigation, players } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { observePlayer } from '../shared/video';
import { youtubePageWindow, youtubeShortId } from '../shared/youtube-page';

interface YouTubePlayerElement extends HTMLElement {
  setPlaybackRate?(rate: number): void;
}

export const youtubePlayer = definePlugin({
  id: 'youtube-player',
  requires: [navigation],
  provides: [players],
  activate(ctx) {
    const page = ctx.get(navigation);
    const service = observePlayer(() => {
      const mediaId = page.mediaId();
      if (!mediaId) return undefined;
      // YouTube keeps the watch player mounted behind the Shorts feed.
      const root = document.getElementById(youtubeShortId() ? 'shorts-player' : 'movie_player');
      const video = root?.querySelector<HTMLVideoElement>('video.html5-main-video, video');
      if (!root || !video) return undefined;
      return {
        mediaId,
        root,
        video,
        setSiteRate(rate) {
          try {
            const nativePlayer = youtubePageWindow().document.getElementById(root.id) as YouTubePlayerElement | null;
            nativePlayer?.setPlaybackRate?.(rate);
          } catch {
            // The HTML video still supports rates that the current YouTube player rejects.
          }
        },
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
