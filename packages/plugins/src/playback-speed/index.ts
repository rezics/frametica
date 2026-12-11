import { players, preferences, requirePlayer, speedCommand } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const playbackSpeed = definePlugin({
  id: 'playback-speed',
  requires: [players, preferences],
  provides: [speedCommand],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    ctx.provide(speedCommand, (id, operation) => {
      const player = requirePlayer(service, id);
      if (operation === 'reset') return player.setRate(1);
      const step = settings.get().speedStep;
      const requested = player.rate + (operation === 'up' ? step : -step);
      const rate = Math.max(0.25, Math.min(4, Math.round(requested * 100) / 100));
      try {
        return player.setRate(rate);
      } catch {
        throw new Error('The player does not support this speed.');
      }
    });
  },
});
