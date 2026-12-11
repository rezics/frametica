import { openSettings } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { Settings } from 'lucide-react';

export const settingsTool = definePlugin({
  id: 'settings-tool',
  requires: [openSettings, toolsPanel],
  activate(ctx) {
    const open = ctx.get(openSettings);
    function SettingsButton() {
      return (
        <Button
          type="button"
          variant="outline"
          aria-label="Frametica settings"
          className="w-full justify-start"
          onClick={open}
        >
          <Settings size={16} aria-hidden="true" />
          Settings
        </Button>
      );
    }
    ctx.onDispose(ctx.get(toolsPanel).add({ id: 'settings', View: SettingsButton }));
  },
});
