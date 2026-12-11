import { playerView, shortcuts } from '@frametica/contracts';
import { toolsPanel } from '@frametica/ui/tools';
import { Maximize } from 'lucide-react';
import { defineFeature } from '../sdk';

export const features = [
  defineFeature({
    id: 'html5-web-fullscreen',
    label: 'Web fullscreen',
    icon: 'maximize',
    group: 'display',
    description: 'Fill the window with the active video. Press W to toggle and Esc to return.',
    zh: { label: '网页全屏', description: '按 W 将当前视频铺满窗口，按 Esc 还原。' },
    requires: [playerView, shortcuts, toolsPanel],
    permissions: ['page.style'],
    activate(ctx) {
      const view = ctx.get(playerView);
      const toggle = () => view.setWebFullscreen(view.mode() !== 'web-fullscreen');
      ctx.onDispose(() => view.setWebFullscreen(false));
      ctx.onDispose(
        ctx.get(shortcuts).register({
          id: 'player.toggle-web-fullscreen',
          label: 'Web fullscreen',
          zh: '网页全屏',
          defaults: ['w', 'escape'],
          when: (_player, binding) =>
            binding.defaultKey === 'escape' ? view.mode() === 'web-fullscreen' : view.mode() !== 'fullscreen',
          run: toggle,
        }),
      );
      ctx.onDispose(
        ctx.get(toolsPanel).add({
          id: 'web-fullscreen',
          label: 'Web fullscreen',
          zh: '网页全屏',
          icon: <Maximize size={17} aria-hidden="true" />,
          open: toggle,
        }),
      );
    },
  }),
];
