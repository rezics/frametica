import type { Player } from '@frametica/contracts';
import { capability, definePlugin } from '@frametica/core';

export const youtubeControls = capability<{
  captureGroup(player: Player): HTMLElement | undefined;
  fullscreenAnchor(player: Player): HTMLElement | undefined;
  settings(player: Player): HTMLElement | undefined;
  speedPane(player: Player): HTMLElement | undefined;
}>('youtube.controls');

export const youtubeToolbarSlots = definePlugin({
  id: 'youtube-toolbar-slots',
  provides: [youtubeControls],
  activate(ctx) {
    const settings = (player: Player) => {
      const target = player.root.querySelector('.ytp-settings-button')?.getAttribute('aria-controls');
      const linked = target ? player.root.ownerDocument.getElementById(target) : null;
      if (linked?.matches('.ytp-settings-menu') && player.root.contains(linked)) return linked;
      const menus = player.root.querySelectorAll<HTMLElement>(
        '.ytp-settings-menu:not(.ytpa-ambientlight-settings-menu)',
      );
      return [...menus].find((menu) => menu.getClientRects().length) ?? menus[0];
    };
    ctx.provide(youtubeControls, {
      captureGroup(player) {
        const right = player.root.querySelector<HTMLElement>('.ytp-right-controls');
        return right?.querySelector<HTMLElement>(':scope > .ytp-right-controls-left') ?? right ?? undefined;
      },
      fullscreenAnchor: (player) =>
        player.root.querySelector<HTMLElement>('.ytp-right-controls .ytp-fullscreen-button') ?? undefined,
      settings,
      speedPane(player) {
        const menu = settings(player);
        if (!menu?.getClientRects().length) return undefined;
        const modern = menu.querySelector<HTMLElement>('.ytp-variable-speed-panel-content');
        if (modern?.closest('.ytp-panel')?.getClientRects().length) return modern;
        // Older players use a radio list. Identify speed options independently of the page language.
        return [...menu.querySelectorAll<HTMLElement>('.ytp-panel-menu')].find(
          (pane) =>
            pane.parentElement?.querySelector('.ytp-panel-back-button') &&
            (pane.hasAttribute('data-frametica-native-speed') || pane.getClientRects().length) &&
            [...pane.querySelectorAll('[role="menuitemradio"] .ytp-menuitem-label')].filter((item) =>
              /^\d+[.,]\d+\s*[x×]?$/i.test(item.textContent?.trim() ?? ''),
            ).length >= 3,
        );
      },
    });
  },
});
