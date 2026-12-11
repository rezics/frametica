import { players, preferences, requirePlayer, shortcuts, speedCommand, speedLimits } from '@frametica/contracts';
import type { SpeedOperation } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export function createPlaybackSpeed(keys?: { up: string; down: string }) {
  return definePlugin({
    id: 'playback-speed',
    requires: [players, preferences, shortcuts],
    provides: [speedCommand],
    activate(ctx) {
      const service = ctx.get(players);
      const settings = ctx.get(preferences);
      function setSpeed(id: string, operation: SpeedOperation) {
        const player = requirePlayer(service, id);
        const step = Number(settings.options('playback-speed').speedStep ?? 0.25);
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
      }
      ctx.provide(speedCommand, setSpeed);
      for (const operation of ['up', 'down'] as const) {
        ctx.onDispose(
          ctx.get(shortcuts).register({
            id: `playback.speed-${operation}`,
            label: operation === 'up' ? 'Increase playback speed' : 'Decrease playback speed',
            defaults: keys ? [keys[operation]] : [],
            run: (player) => {
              setSpeed(player.id, operation);
            },
          }),
        );
      }
    },
  });
}
