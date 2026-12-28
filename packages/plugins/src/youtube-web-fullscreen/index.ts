import { players, playerView, shortcuts, toggleWebFullscreen } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element } from '../shared/dom';

const styles = `
  html[data-frametica-scroll-lock], html[data-frametica-scroll-lock] body { overflow: hidden !important; }
  #movie_player[data-frametica-web-fullscreen] { position: fixed !important; inset: 0 !important;
    z-index: 2147483647 !important; box-sizing: border-box !important; margin: 0 !important;
    width: 100vw !important; width: 100dvw !important; height: 100vh !important; height: 100dvh !important;
    max-width: none !important; max-height: none !important; border: 0 !important; border-radius: 0 !important;
    padding: 0 !important; overflow: hidden !important; background: #000 !important; }
  #movie_player[data-frametica-web-fullscreen]::backdrop { background: #000; }
  #movie_player[data-frametica-web-fullscreen] .html5-video-container { position: absolute !important;
    inset: 0 !important; width: 100% !important; height: 100% !important; }
  #movie_player[data-frametica-web-fullscreen] video.html5-main-video { position: absolute !important; inset: 0 !important;
    width: 100% !important; height: 100% !important; object-fit: contain !important; }
  #movie_player[data-frametica-web-fullscreen] .ytp-chrome-bottom { left: 12px !important; width: calc(100% - 24px) !important; }
`;

export const youtubeWebFullscreen = definePlugin({
  id: 'youtube-web-fullscreen',
  requires: [players, playerView, shortcuts],
  provides: [toggleWebFullscreen],
  activate(ctx) {
    const service = ctx.get(players);
    const view = ctx.get(playerView);
    const style = element('style', styles);
    document.head.append(style);
    let active: { player: Player; popover: boolean } | undefined;

    function exit() {
      if (!active) return;
      const {
        player: { root },
        popover,
      } = active;
      active = undefined;
      if (popover) {
        if (root.matches(':popover-open')) root.hidePopover();
        root.removeAttribute('popover');
      }
      root.removeAttribute('data-frametica-web-fullscreen');
      document.documentElement.removeAttribute('data-frametica-scroll-lock');
      view.setWebFullscreen(false);
      window.dispatchEvent(new Event('resize'));
    }

    function enter(player: Player) {
      const root = player.root;
      root.dataset.frameticaWebFullscreen = '';
      document.documentElement.dataset.frameticaScrollLock = '';
      let popover = false;
      if (typeof root.showPopover === 'function' && !root.hasAttribute('popover')) {
        // The top layer keeps YouTube's fixed masthead behind the video without moving the player.
        root.setAttribute('popover', 'manual');
        try {
          root.showPopover();
          popover = true;
        } catch {
          root.removeAttribute('popover');
        }
      }
      active = { player, popover };
      view.setWebFullscreen(true);
      // YouTube caches the seek track width until its viewport resize handler runs.
      window.dispatchEvent(new Event('resize'));
    }

    const toggle = () => {
      const player = service.current();
      if (active) exit();
      else if (player?.root.id === 'movie_player' && view.mode() !== 'fullscreen') enter(player);
    };
    ctx.provide(toggleWebFullscreen, toggle);
    ctx.onDispose(
      ctx.get(shortcuts).register({
        id: 'player.toggle-web-fullscreen',
        label: 'Web fullscreen',
        zh: '网页全屏',
        defaults: ['w', 'escape'],
        when: (player, binding) =>
          binding.defaultKey === 'escape'
            ? !!active
            : player.root.id === 'movie_player' && view.mode() !== 'fullscreen',
        run: toggle,
      }),
    );

    ctx.onDispose(
      service.watch(() => {
        const current = service.current();
        if (active && (current?.root !== active.player.root || current.mediaId !== active.player.mediaId)) exit();
      }),
    );
    ctx.onDispose(
      view.watch(() => {
        if (view.mode() === 'fullscreen') exit();
      }),
    );
    document.addEventListener(
      'click',
      (event) => {
        if (!active || !(event.target instanceof Element) || !active.player.root.contains(event.target)) return;
        if (event.target.closest('.ytp-size-button, .ytp-fullscreen-button')) exit();
      },
      { capture: true, signal: ctx.signal },
    );
    ctx.onDispose(() => {
      exit();
      style.remove();
    });
  },
});
