import { html5Player } from '@frametica/plugins/html5-player';
import { floatingToolbarSlots } from '@frametica/plugins/floating-toolbar-slots';
import { frameCaptureButton } from '@frametica/plugins/frame-capture-button';
import { playbackSpeedControls } from '@frametica/plugins/playback-speed-controls';
import { settingsButton } from '@frametica/plugins/settings-button';
import { toolbarRegistry } from '@frametica/plugins/toolbar-registry';
import { toolbarRenderer } from '@frametica/plugins/toolbar-renderer';
import { definePreset } from '../preset';
import { commonFeatures, commonServices } from './shared';
import metadata from './metadata.json';

export default definePreset({
  ...metadata.default,
  id: 'default',
  services: [html5Player, ...commonServices, toolbarRegistry, toolbarRenderer, floatingToolbarSlots, settingsButton],
  features: commonFeatures('default', playbackSpeedControls, frameCaptureButton),
});
