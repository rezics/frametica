import { players, thumbnailProvider, thumbnails } from '@frametica/contracts';
import type { ThumbnailState } from '@frametica/contracts';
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
    const idle: ThumbnailState = { status: 'idle' };
    let state = idle as ThumbnailState;
    let pending: AbortController | undefined;
    function refresh(force = false) {
      const next = service.current()?.mediaId;
      if (!force && mediaId === next) return;
      pending?.abort();
      mediaId = next;
      state = next ? { status: 'loading' } : idle;
      changed.emit();
      if (!next) return;
      const request = new AbortController();
      pending = request;
      void provider.resolve(next, request.signal).then(
        (result) => {
          if (request.signal.aborted || service.current()?.mediaId !== next) return;
          state = result ? { status: 'ready', url: result } : { status: 'unavailable' };
          changed.emit();
        },
        (error: unknown) => {
          if (request.signal.aborted || service.current()?.mediaId !== next) return;
          console.warn('[Frametica] Could not load the video thumbnail', error);
          state = { status: 'unavailable' };
          changed.emit();
        },
      );
    }
    ctx.onDispose(service.watch(() => refresh()));
    ctx.onDispose(() => pending?.abort());
    const getState = (id: string) => {
      const player = service.current();
      return player?.id === id && player.mediaId === mediaId ? state : idle;
    };
    ctx.provide(thumbnails, {
      current(id) {
        const cover = getState(id);
        return cover.status === 'ready' ? cover.url : undefined;
      },
      state: getState,
      retry(id) {
        if (service.current()?.id === id) refresh(true);
      },
      watch: changed.watch,
    });
    refresh();
  },
});
