import { players, playerView } from '@frametica/contracts';
import type { PlayerViewMode } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';
import { observeDocument } from '../shared/dom';

export const youtubeViewMode = definePlugin({
  id: 'youtube-view-mode',
  requires: [players],
  provides: [playerView],
  activate(ctx) {
    const current = ctx.get(players);
    const changes = notifications();
    let webFullscreen = false;
    function mode(): PlayerViewMode {
      const root = current.current()?.root;
      const watch = root?.closest('ytd-watch-flexy');
      if (
        document.fullscreenElement ||
        root?.classList.contains('ytp-fullscreen') ||
        watch?.hasAttribute('fullscreen')
      ) {
        return 'fullscreen';
      }
      if (webFullscreen) return 'web-fullscreen';
      if (watch?.hasAttribute('theater') || root?.closest('#player-theater-container, #full-bleed-container'))
        return 'theater';
      return 'normal';
    }
    let previous = mode();
    function update() {
      const next = mode();
      if (next === previous) return;
      previous = next;
      changes.emit();
    }
    observeDocument(update, ctx.signal, ['class', 'theater', 'fullscreen']);
    document.addEventListener('fullscreenchange', update, { signal: ctx.signal });
    ctx.onDispose(current.watch(update));
    ctx.provide(playerView, {
      mode,
      watch: changes.watch,
      setWebFullscreen(active) {
        webFullscreen = active;
        update();
      },
    });
  },
});
