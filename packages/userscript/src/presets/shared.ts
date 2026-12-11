import { frameCapture } from '@frametica/plugins/frame-capture';
import { playbackSpeed } from '@frametica/plugins/playback-speed';
import { settingsPanel } from '@frametica/plugins/settings-panel';

export const commonPlugins = [playbackSpeed, frameCapture, settingsPanel] as const;

export const commonFeatures = [
  { id: playbackSpeed.id, label: 'Playback speed controls', defaultEnabled: true },
  { id: frameCapture.id, label: 'Video screenshots', defaultEnabled: true },
] as const;
