import { players, thumbnailProvider, thumbnails } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';

export const thumbnail = definePlugin({
  id: 'thumbnail',
  requires: [players, thumbnailProvider],
  provides: [thumbnails],
  activate(ctx) {
    const service = ctx.get(players);
    const provider = ctx.get(thumbnailProvider);
    const changed = notifications();
    let mediaId: string | undefined;
    let url: URL | undefined;
    let pending: AbortController | undefined;
    function refresh() {
      const next = service.current()?.mediaId;
      if (mediaId === next) return;
      pending?.abort();
      mediaId = next;
      url = undefined;
      changed.emit();
      if (!next) return;
      const request = new AbortController();
      pending = request;
      void provider.resolve(next, request.signal).then(
        (result) => {
          if (request.signal.aborted || service.current()?.mediaId !== next) return;
          url = result;
          changed.emit();
        },
        (error: unknown) => {
          if (!request.signal.aborted) console.warn('[Frametica] Could not load the video thumbnail', error);
        },
      );
    }
    ctx.onDispose(service.watch(refresh));
    ctx.onDispose(() => pending?.abort());
    ctx.provide(thumbnails, {
      current(playerId) {
        const player = service.current();
        return player?.id === playerId && player.mediaId === mediaId ? url : undefined;
      },
      watch: changed.watch,
    });
    refresh();
  },
});
