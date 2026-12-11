import { players, playerView, toggleWebFullscreen } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { icon } from '../shared/icons';
import { playerTooltip } from '../shared/youtube-player-tooltip';
import { youtubeControls } from '../youtube-toolbar-slots';

export const youtubeWebFullscreenButton = definePlugin({
  id: 'youtube-web-fullscreen-button',
  requires: [players, playerView, toggleWebFullscreen, youtubeControls],
  activate(ctx) {
    const service = ctx.get(players);
    const view = ctx.get(playerView);
    const slots = ctx.get(youtubeControls);
    const toggle = ctx.get(toggleWebFullscreen);
    const button = element('button');
    button.type = 'button';
    button.className = 'ytp-button frametica-player-button frametica-web-fullscreen';
    const hideTooltip = playerTooltip(button, ctx.signal);
    let lastActive: boolean | undefined;

    function mount() {
      const player = service.current();
      const anchor = player && slots.fullscreenAnchor(player);
      const mode = view.mode();
      if (!anchor || mode === 'fullscreen') {
        hideTooltip();
        button.remove();
        return;
      }
      const active = mode === 'web-fullscreen';
      if (lastActive !== active) {
        lastActive = active;
        const label = active ? 'Exit web fullscreen' : 'Web fullscreen';
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', String(active));
        button.replaceChildren(icon(active ? 'minimize' : 'maximize', 30));
      }
      if (button.parentElement !== anchor.parentElement || button.nextElementSibling !== anchor) anchor.before(button);
    }

    button.addEventListener(
      'click',
      (event) => {
        event.stopPropagation();
        toggle();
      },
      { signal: ctx.signal },
    );
    const schedule = onNextFrame(mount, ctx.signal);
    observeDocument(schedule, ctx.signal);
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(view.watch(schedule));
    ctx.onDispose(() => button.remove());
    schedule();
  },
});
