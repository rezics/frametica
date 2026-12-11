import { toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const floatingToolbarSlots = definePlugin({
  id: 'floating-toolbar-slots',
  requires: [toolbar],
  activate(ctx) {
    const registry = ctx.get(toolbar);
    ctx.onDispose(
      registry.addSurfaceProvider(({ root }) => {
        const fullscreen = document.fullscreenElement;
        const container =
          fullscreen instanceof HTMLElement && (fullscreen.contains(root) || root.contains(fullscreen))
            ? fullscreen
            : document.body;
        if (!container || container instanceof HTMLVideoElement) return [];
        return [
          {
            id: 'frametica-floating',
            kind: 'floating',
            slots: [
              {
                id: 'controls',
                roles: ['playback', 'capture', 'utility'],
                layout: { edge: 'bottom', orientation: 'horizontal', align: 'end' },
                container,
              },
            ],
          },
        ];
      }),
    );
  },
});
