import { captionExport } from '@frametica/plugins/caption-export';
import { captionTool } from '@frametica/plugins/caption-tool';
import { floatingTools } from '@frametica/plugins/floating-tools';
import { settingsTool } from '@frametica/plugins/settings-tool';
import { playbackSpeedPresets } from '@frametica/plugins/speed-presets';
import { thumbnail } from '@frametica/plugins/thumbnail';
import { thumbnailTool } from '@frametica/plugins/thumbnail-tool';
import { youtubeCaptions } from '@frametica/plugins/youtube-captions';
import { youtubeFrameCapture } from '@frametica/plugins/youtube-frame-capture';
import { youtubeNavigation } from '@frametica/plugins/youtube-navigation';
import { youtubePlayer } from '@frametica/plugins/youtube-player';
import { youtubeShareCard } from '@frametica/plugins/youtube-share-card';
import { youtubeShortcuts } from '@frametica/plugins/youtube-shortcuts';
import { youtubeSpeedControl } from '@frametica/plugins/youtube-speed-control';
import { youtubeThumbnailProvider } from '@frametica/plugins/youtube-thumbnail-provider';
import { youtubeToolbarSlots } from '@frametica/plugins/youtube-toolbar-slots';
import { youtubeViewMode } from '@frametica/plugins/youtube-view-mode';
import { youtubeWebFullscreen } from '@frametica/plugins/youtube-web-fullscreen';
import { youtubeWebFullscreenButton } from '@frametica/plugins/youtube-web-fullscreen-button';
import { definePreset } from '../preset';
import { commonFeatures, commonPlugins } from './shared';
import metadata from './metadata.json';

export default definePreset({
  ...metadata.youtube,
  plugins: [
    youtubeNavigation,
    youtubePlayer,
    youtubeToolbarSlots,
    youtubeViewMode,
    youtubeThumbnailProvider,
    youtubeCaptions,
    ...commonPlugins,
    playbackSpeedPresets,
    youtubeSpeedControl,
    youtubeFrameCapture,
    floatingTools,
    thumbnail,
    thumbnailTool,
    youtubeShareCard,
    captionExport,
    captionTool,
    settingsTool,
    youtubeShortcuts,
    youtubeWebFullscreen,
    youtubeWebFullscreenButton,
  ],
  features: [
    ...commonFeatures,
    {
      id: thumbnail.id,
      label: 'Video thumbnail tools',
      group: 'tools',
      description: 'Preview the cover, open the image, or copy its link.',
      defaultEnabled: true,
    },
    {
      id: captionExport.id,
      label: 'Subtitle downloads',
      group: 'tools',
      description: 'Export the current YouTube transcript as WebVTT.',
      defaultEnabled: true,
    },
    {
      id: youtubeShareCard.id,
      label: 'Video share cards',
      group: 'tools',
      description: 'Copy or download a PNG card for the current YouTube video.',
      defaultEnabled: true,
    },
    {
      id: youtubeWebFullscreen.id,
      label: 'Web fullscreen',
      group: 'display',
      description: 'Fill the browser viewport from the player controls.',
      defaultEnabled: true,
    },
  ],
  speedStep: 0.25,
  showSpeedPanelSetting: true,
});
