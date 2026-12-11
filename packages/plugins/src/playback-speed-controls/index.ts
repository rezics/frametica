import { speedCommand, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { icon } from '../shared/icons';

export const playbackSpeedControls = definePlugin({
  id: 'playback-speed-controls',
  requires: [speedCommand, toolbar],
  activate(ctx) {
    const changeSpeed = ctx.get(speedCommand);
    const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
    ctx.onDispose(
      ctx.get(toolbar).contribute({
        id: 'speed',
        roles: ['playback', 'utility'],
        layout: { edge: 'bottom', align: 'start' },
        controls: [
          {
            id: 'down',
            icon: () => icon('minus', 16),
            label: 'Decrease speed',
            zh: '降低倍速',
            run: (player) => {
              changeSpeed(player.id, 'down');
            },
          },
          { id: 'rate', label: 'Playback speed', zh: '播放速度', value: (player) => `${format.format(player.rate)}×` },
          {
            id: 'up',
            icon: () => icon('plus', 16),
            label: 'Increase speed',
            zh: '提高倍速',
            run: (player) => {
              changeSpeed(player.id, 'up');
            },
          },
          {
            id: 'reset',
            icon: () => icon('rotate-ccw', 16),
            label: 'Reset speed',
            zh: '重置倍速',
            run: (player) => {
              changeSpeed(player.id, 'reset');
            },
          },
        ],
      }),
    );
  },
});
