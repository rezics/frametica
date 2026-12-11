import { floatingToolbarSlots } from '@frametica/plugins/floating-toolbar-slots';
import { frameCapture } from '@frametica/plugins/frame-capture';
import { frameCaptureButton } from '@frametica/plugins/frame-capture-button';
import { playbackSpeed } from '@frametica/plugins/playback-speed';
import { playbackSpeedControls } from '@frametica/plugins/playback-speed-controls';
import { settingsPanel } from '@frametica/plugins/settings-panel';
import { toolbarRegistry } from '@frametica/plugins/toolbar-registry';
import { toolbarRenderer } from '@frametica/plugins/toolbar-renderer';

export const commonPlugins = [
  toolbarRegistry, toolbarRenderer, floatingToolbarSlots, playbackSpeed, playbackSpeedControls,
  frameCapture, frameCaptureButton, settingsPanel,
] as const;

export const commonFeatures = [
  { id: playbackSpeed.id, label: 'Playback speed controls', defaultEnabled: true },
  { id: frameCapture.id, label: 'Video screenshots', defaultEnabled: true },
] as const;
