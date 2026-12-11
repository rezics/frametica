import { openSettings } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { toolsPanel } from '@frametica/ui/tools';
import { Settings } from 'lucide-react';

export const settingsTool = definePlugin({
  id: 'settings-tool',
  requires: [openSettings, toolsPanel],
  activate(ctx) {
    const open = ctx.get(openSettings);
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'settings',
        label: 'Frametica settings',
        zh: 'Frametica 设置',
        placement: 'header',
        scope: 'page',
        icon: <Settings size={16} aria-hidden="true" />,
        open,
      }),
    );
  },
});
