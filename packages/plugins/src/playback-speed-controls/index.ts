import { speedCommand, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const playbackSpeedControls = definePlugin({
  id: 'playback-speed-controls',
  requires: [speedCommand, toolbar],
  activate(ctx) {
    const changeSpeed = ctx.get(speedCommand);
    const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
    ctx.onDispose(ctx.get(toolbar).contribute({
      id: 'speed',
      roles: ['playback', 'utility'],
      layout: { edge: 'bottom', align: 'start' },
      controls: [
        { id: 'down', text: '−', label: 'Decrease speed', run: (player) => { changeSpeed(player.id, 'down'); } },
        { id: 'rate', label: 'Playback speed', value: (player) => `${format.format(player.rate)}×` },
        { id: 'up', text: '+', label: 'Increase speed', run: (player) => { changeSpeed(player.id, 'up'); } },
        { id: 'reset', text: '↺', label: 'Reset speed', run: (player) => { changeSpeed(player.id, 'reset'); } },
      ],
    }));
  },
});
