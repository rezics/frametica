import { captureCommand, frameGallery, players, requirePlayer, shortcuts } from '@frametica/contracts';
import type { CapturedFrame } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';

export const frameGalleryState = definePlugin({
  id: 'frame-gallery',
  requires: [captureCommand, players, shortcuts],
  provides: [frameGallery],
  activate(ctx) {
    const service = ctx.get(players);
    const capture = ctx.get(captureCommand);
    const changes = notifications();
    let frames: readonly CapturedFrame[] = [];
    let nextId = 0;
    function update(next: readonly CapturedFrame[]) {
      if (next.length === frames.length) return;
      frames = next;
      changes.emit();
    }
    function current(frame: CapturedFrame) {
      const player = service.current();
      if (player && (frame.mediaId ? player.mediaId === frame.mediaId : player.id === frame.playerId)) return player;
    }
    async function addFrame(id: string) {
      const player = requirePlayer(service, id);
      const sequence = ++nextId;
      const time = Number.isFinite(player.time) ? Math.max(0, player.time) : 0;
      const filename = `frametica-${new Date().toISOString().replace(/[:.]/g, '-')}-${sequence}.png`;
      const blob = await capture(id);
      ctx.signal.throwIfAborted();
      update(
        [
          ...frames,
          { id: sequence, mediaId: player.mediaId, playerId: id, time, filename, blob, link: player.linkAt?.(time) },
        ].sort((first, second) => second.id - first.id),
      );
    }
    ctx.provide(frameGallery, {
      capture: addFrame,
      frames: () => frames,
      watch: changes.watch,
      remove: (id) => update(frames.filter((frame) => frame.id !== id)),
      clear: () => update([]),
      canJump: (frame) => Boolean(current(frame) || frame.link),
      jump(frame) {
        const player = current(frame);
        if (player) player.seek(frame.time);
        else if (frame.link) window.open(frame.link.href, '_blank', 'noopener,noreferrer');
      },
    });
    ctx.onDispose(
      ctx.get(shortcuts).register({
        id: 'capture.frame',
        label: 'Capture video frame',
        zh: '视频截图',
        when: (player) => player.canCapture,
        run: (player) => addFrame(player.id),
      }),
    );
  },
});
