import { navigation } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import { observeDocument } from '../shared/dom';
import { youtubeShortId } from '../shared/youtube-page';

function videoId() {
  if (location.pathname !== '/watch') return youtubeShortId();
  const id = new URLSearchParams(location.search).get('v');
  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}

export const youtubeNavigation = definePlugin({
  id: 'youtube-navigation',
  provides: [navigation],
  activate(ctx) {
    const changed = notifications();
    let navigating = false;
    let previous = videoId();
    const mediaId = () => (navigating ? undefined : videoId());
    function update() {
      const current = mediaId();
      if (current === previous) return;
      previous = current;
      changed.emit();
    }
    document.addEventListener(
      'yt-navigate-start',
      () => {
        navigating = true;
        update();
      },
      { signal: ctx.signal },
    );
    function finish() {
      navigating = false;
      update();
    }
    document.addEventListener('yt-navigate-finish', finish, { signal: ctx.signal });
    window.addEventListener('popstate', finish, { signal: ctx.signal });
    observeDocument(update, ctx.signal);
    ctx.provide(navigation, { mediaId, watch: changed.watch });
  },
});
