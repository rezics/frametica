import { captureCommand, players, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { downloadBlob, frameFilename } from '../shared/download';
import { icon } from '../shared/icons';

export const frameCaptureButton = definePlugin({
  id: 'frame-capture-button',
  requires: [captureCommand, players, toolbar],
  activate(ctx) {
    const capture = ctx.get(captureCommand);
    const service = ctx.get(players);
    ctx.onDispose(
      ctx.get(toolbar).contribute({
        id: 'capture',
        roles: ['capture', 'utility'],
        anchor: 'fullscreen',
        controls: [
          {
            id: 'frame',
            label: 'Save video frame',
            icon: () => icon('camera', 16),
            enabled: (player) => player.canCapture,
            async run(player) {
              const blob = await capture(player.id);
              const current = service.current();
              if (ctx.signal.aborted || current?.id !== player.id || current.mediaId !== player.mediaId) return;
              downloadBlob(blob, frameFilename());
              return 'Screenshot saved';
            },
          },
        ],
      }),
    );
  },
});
