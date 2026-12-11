import { preferences, speedPresets } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

export const playbackSpeedPresets = definePlugin({
  id: 'speed-presets',
  requires: [preferences],
  provides: [speedPresets],
  activate(ctx) {
    const settings = ctx.get(preferences);
    ctx.provide(speedPresets, {
      list: () => settings.get().speedPresets,
      watch: settings.watch,
      add(rate) {
        if (!Number.isFinite(rate) || rate <= 0)
          return Promise.reject(new Error('Enter a playback speed greater than zero.'));
        return settings.update(({ speedPresets }) => ({ speedPresets: [...speedPresets, rate] }));
      },
      remove(rate) {
        return settings.update(({ speedPresets }) => ({
          speedPresets: speedPresets.filter((value) => value !== rate),
        }));
      },
    });
  },
});
