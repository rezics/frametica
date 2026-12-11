import { openSettings, toolbar } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { icon } from '../shared/icons';

export const settingsButton = definePlugin({
  id: 'settings-button',
  requires: [openSettings, toolbar],
  activate(ctx) {
    ctx.onDispose(
      ctx.get(toolbar).contribute({
        id: 'settings',
        roles: ['utility'],
        layout: { edge: 'bottom', align: 'end' },
        controls: [
          {
            id: 'open',
            icon: () => icon('settings', 16),
            label: 'Frametica settings',
            zh: 'Frametica 设置',
            run: ctx.get(openSettings),
          },
        ],
      }),
    );
  },
});
