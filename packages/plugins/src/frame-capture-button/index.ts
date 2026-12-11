import { frameGallery, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { icon } from '../shared/icons';

export const frameCaptureButton = definePlugin({
  id: 'frame-capture-button',
  requires: [frameGallery, toolbar],
  activate(ctx) {
    const gallery = ctx.get(frameGallery);
    ctx.onDispose(
      ctx.get(toolbar).contribute({
        id: 'capture',
        roles: ['capture', 'utility'],
        anchor: 'fullscreen',
        controls: [
          {
            id: 'frame',
            label: 'Capture video frame',
            zh: '视频截图',
            icon: () => icon('camera', 16),
            enabled: (player) => player.canCapture,
            async run(player) {
              await gallery.capture(player.id);
            },
          },
        ],
      }),
    );
  },
});
