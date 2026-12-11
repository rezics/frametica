import { thumbnails, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const thumbnailControls = definePlugin({
  id: 'thumbnail-controls',
  requires: [thumbnails, toolbar],
  activate(ctx) {
    const service = ctx.get(thumbnails);
    const registry = ctx.get(toolbar);
    ctx.onDispose(service.watch(registry.invalidate));
    ctx.onDispose(registry.contribute({
      id: 'thumbnail',
      roles: ['utility', 'capture'],
      layout: { edge: 'bottom', align: 'end' },
      controls: [{
        id: 'open', text: 'Cover', label: 'Open video thumbnail',
        enabled: (player) => Boolean(service.current(player.id)),
        run(player) {
          const url = service.current(player.id);
          if (url) window.open(url.href, '_blank', 'noopener,noreferrer');
        },
      }, {
        id: 'copy', text: 'Copy', label: 'Copy video thumbnail link',
        enabled: (player) => Boolean(service.current(player.id)),
        async run(player) {
          const url = service.current(player.id);
          if (!url) return;
          if (!navigator.clipboard) throw new Error('Clipboard is unavailable. Open the thumbnail to copy its link.');
          await navigator.clipboard.writeText(url.href);
          return 'Thumbnail link copied';
        },
      }],
    }));
  },
});
