import { captureCommand, players, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const frameCaptureButton = definePlugin({
  id: 'frame-capture-button',
  requires: [captureCommand, players, toolbar],
  activate(ctx) {
    const capture = ctx.get(captureCommand);
    const service = ctx.get(players);
    ctx.onDispose(ctx.get(toolbar).contribute({
      id: 'capture',
      roles: ['capture', 'utility'],
      anchor: 'fullscreen',
      controls: [{
        id: 'frame', text: 'Shot', label: 'Save video frame',
        enabled: (player) => player.canCapture,
        async run(player) {
          const blob = await capture(player.id);
          const current = service.current();
          if (ctx.signal.aborted || current?.id !== player.id || current.mediaId !== player.mediaId) return;
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `frametica-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
          try {
            link.click();
          } finally {
            window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
          }
          return 'Screenshot saved';
        },
      }],
    }));
  },
});
