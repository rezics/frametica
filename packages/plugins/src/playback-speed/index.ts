import { players, preferences, requirePlayer, speedCommand, speedLimits } from '@frametica/contracts';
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
      const step = settings.get().speedStep;
      const requested =
        typeof operation === 'number'
          ? operation
          : operation === 'reset'
            ? 1
            : player.rate + (operation === 'up' ? step : -step);
      if (!Number.isFinite(requested) || (typeof operation === 'number' && requested <= 0)) {
        throw new Error('Enter a playback speed greater than zero.');
      }
      const rate =
        typeof operation === 'number' || operation === 'reset'
          ? requested
          : Math.max(speedLimits.min, Math.min(speedLimits.max, Math.round(requested * 100) / 100));
      try {
        return player.setRate(rate);
      } catch {
        throw new Error('The player does not support this speed.');
      }
    });
  },
});
