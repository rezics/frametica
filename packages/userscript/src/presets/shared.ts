import { frameCapture } from '@frametica/plugins/frame-capture';
import { frameGalleryState } from '@frametica/plugins/frame-gallery';
import { frameGalleryView } from '@frametica/plugins/frame-gallery-view';
import { playbackSpeed } from '@frametica/plugins/playback-speed';
import { settingsPanel } from '@frametica/plugins/settings-panel';
import { shortcutRegistry } from '@frametica/plugins/shortcuts';

export const commonPlugins = [
  shortcutRegistry,
  playbackSpeed,
  frameCapture,
  frameGalleryState,
  frameGalleryView,
  settingsPanel,
] as const;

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
    description: 'Keep video frames in the screenshot gallery and export them as PNGs.',
    defaultEnabled: true,
  },
] as const;
