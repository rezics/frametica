import { openSettings, toolsPanel } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { toolAction } from '../shared/tool-widget';

export const settingsTool = definePlugin({
  id: 'settings-tool',
  requires: [openSettings, toolsPanel],
  activate(ctx) {
    const open = ctx.get(openSettings);
    ctx.onDispose(ctx.get(toolsPanel).add({
      id: 'settings',
      mount(container, signal) {
        const button = toolAction('Settings', 'settings', 'Frametica settings');
        button.addEventListener('click', open, { signal });
        container.append(button);
      },
    }));
  },
});
