import { frameCapture } from '@frametica/plugins/frame-capture';
import { playbackSpeed } from '@frametica/plugins/playback-speed';
import { settingsPanel } from '@frametica/plugins/settings-panel';

export const commonPlugins = [playbackSpeed, frameCapture, settingsPanel] as const;

export const commonFeatures = [
  {
    id: playbackSpeed.id,
    label: 'Playback speed controls',
    group: 'playback',
    description: 'Adjust playback and manage your saved speeds.',
    defaultEnabled: true,
  },
  {
    id: frameCapture.id,
    label: 'Video screenshots',
    group: 'tools',
    description: 'Save the current video frame as a PNG.',
    defaultEnabled: true,
  },
] as const;
