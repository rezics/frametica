import { frameGallery, players, preferences, shortcuts, speedCommand } from '@frametica/contracts';
import type { Feature, Player, SettingField } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { toolsPanel } from '@frametica/ui/tools';
import { Puzzle } from 'lucide-react';
import { limits, packageId } from './source';
import type { Command, Origin, Package } from './source';

function control(player: Player, command: Command, amount: number) {
  if (command.action === 'seek') return player.seek(Math.max(0, player.time + amount));
  if (command.action === 'copy-time') {
    const seconds = Math.floor(player.time);
    const format = (n: number) => String(n).padStart(2, '0');
    return navigator.clipboard.writeText(
      [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(format).join(':'),
    );
  }
  const video = player.element;
  if (!(video instanceof HTMLVideoElement)) throw new Error('This command needs an HTML5 video.');
  switch (command.action) {
    case 'play-pause':
      return video.paused ? video.play() : video.pause();
    case 'toggle-loop':
      video.loop = !video.loop;
      break;
    case 'volume':
      video.volume = Math.min(1, Math.max(0, video.volume + amount / 100));
      break;
    case 'mute':
      video.muted = !video.muted;
      break;
    case 'picture-in-picture':
      if (document.pictureInPictureElement === video) return document.exitPictureInPicture();
      return video.requestPictureInPicture().then(() => {});
  }
}

export function portableFeature(origin: Origin, pkg: Package): Feature {
  const id = packageId(origin, pkg);
  const settings: Record<string, SettingField> = {};
  const actions = new Set(pkg.commands.map(({ action }) => action));
  const deps = [...(actions.has('rate') ? [speedCommand] : []), ...(actions.has('capture') ? [frameGallery] : [])];
  for (const { action, value, id: key, label, zh } of pkg.commands) {
    if (action === 'rate' || action === 'seek' || action === 'volume') {
      const unit = { volume: '%', rate: '×', seek: 's' }[action];
      settings[key] = {
        type: 'number',
        label: label + ' (' + unit + ')',
        zh: zh && zh + ' (' + unit + ')',
        default: value!,
        ...limits[action],
      };
    }
  }
  return {
    id,
    label: pkg.label,
    description: pkg.description,
    zh: pkg.zh,
    group: 'tools',
    defaultEnabled: true,
    settings,
    permissions: [
      ...(actions.has('capture') ? ['player.capture'] : []),
      ...(actions.has('copy-time') ? ['player.read', 'clipboard.write'] : []),
      ...(pkg.commands.some(({ action }) => action !== 'copy-time' && action !== 'capture') ? ['player.control'] : []),
    ],
    dependencies: [
      ...(actions.has('rate') ? ['playback-speed'] : []),
      ...(actions.has('capture') ? ['frame-capture'] : []),
    ],
    plugins: [
      definePlugin({
        id,
        requires: [players, shortcuts, preferences, toolsPanel, ...deps],
        activate(ctx) {
          const service = ctx.get(players);
          const prefs = ctx.get(preferences);
          for (const command of pkg.commands) {
            const key = id + '/' + command.id;
            const run = async (player: Player) => {
              const amount = Number(prefs.options(id)[command.id]);
              if (command.action === 'capture') return ctx.get(frameGallery).capture(player.id);
              if (command.action === 'rate') {
                ctx.get(speedCommand)(player.id, amount);
                return;
              }
              await control(player, command, amount);
            };
            ctx.onDispose(
              ctx
                .get(shortcuts)
                .register({
                  id: key,
                  label: pkg.label + ' · ' + command.label,
                  zh: (pkg.zh?.label ?? pkg.label) + ' · ' + (command.zh ?? command.label),
                  run,
                }),
            );
            ctx.onDispose(
              ctx.get(toolsPanel).add({
                id: key,
                label: command.label,
                zh: command.zh,
                icon: <Puzzle size={17} aria-hidden="true" />,
                open() {
                  const player = service.current();
                  if (player) void run(player).catch((error: unknown) => console.warn('[Frametica] ' + key, error));
                },
              }),
            );
          }
        },
      }),
    ],
  };
}
