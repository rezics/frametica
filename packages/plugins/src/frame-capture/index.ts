import { captureCommand, players, requirePlayer } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const frameCapture = definePlugin({
  id: 'frame-capture',
  requires: [players],
  provides: [captureCommand],
  activate(ctx) {
    const service = ctx.get(players);
    ctx.provide(captureCommand, (id) => requirePlayer(service, id).capture());
  },
});
