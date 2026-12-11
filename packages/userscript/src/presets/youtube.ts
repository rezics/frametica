import { captionExport } from '@frametica/plugins/caption-export';
import { captionTool } from '@frametica/plugins/caption-tool';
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
import { commonFeatures, commonServices, videoFeatures } from './shared';
import metadata from './metadata.json';

export default definePreset({
  ...metadata.youtube,
  id: 'youtube',
  services: [
    youtubeNavigation,
    youtubePlayer,
    youtubeToolbarSlots,
    youtubeViewMode,
    ...commonServices,
    youtubeShortcuts,
  ],
  features: [
    ...commonFeatures('youtube', youtubeSpeedControl, youtubeFrameCapture),
    ...videoFeatures(
      'youtube',
      [youtubeThumbnailProvider, thumbnail, thumbnailTool],
      [youtubeCaptions, captionExport, captionTool],
      youtubeShareCard,
      [youtubeWebFullscreen, youtubeWebFullscreenButton],
    ),
  ],
});
