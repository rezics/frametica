import { html5Player } from '@frametica/plugins/html5-player';
import { floatingToolbarSlots } from '@frametica/plugins/floating-toolbar-slots';
import { frameCaptureButton } from '@frametica/plugins/frame-capture-button';
import { playbackSpeedControls } from '@frametica/plugins/playback-speed-controls';
import { settingsButton } from '@frametica/plugins/settings-button';
import { toolbarRegistry } from '@frametica/plugins/toolbar-registry';
import { toolbarRenderer } from '@frametica/plugins/toolbar-renderer';
import { definePreset } from '../preset';
import { commonFeatures, commonPlugins } from './shared';

export default definePreset({
  id: 'default',
  name: 'Frametica',
  match: ['https://*/*', 'http://*/*'],
  exclude: ['https://www.youtube.com/*'],
  plugins: [html5Player, ...commonPlugins, toolbarRegistry, toolbarRenderer, floatingToolbarSlots,
    playbackSpeedControls, frameCaptureButton, settingsButton],
  features: commonFeatures,
  speedStep: 0.25,
});
