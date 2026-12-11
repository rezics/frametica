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
import { youtubeSpeedControl } from '@frametica/plugins/youtube-speed-control';
import { youtubeThumbnailProvider } from '@frametica/plugins/youtube-thumbnail-provider';
import { youtubeToolbarSlots } from '@frametica/plugins/youtube-toolbar-slots';
import { youtubeViewMode } from '@frametica/plugins/youtube-view-mode';
import { youtubeWebFullscreen } from '@frametica/plugins/youtube-web-fullscreen';
import { youtubeWebFullscreenButton } from '@frametica/plugins/youtube-web-fullscreen-button';
import { definePreset } from '../preset';
import { commonFeatures, commonPlugins } from './shared';

export default definePreset({
  id: 'youtube',
  name: 'Frametica for YouTube',
  match: ['https://www.youtube.com/*'],
  plugins: [youtubeNavigation, youtubePlayer, youtubeToolbarSlots, youtubeViewMode, youtubeThumbnailProvider, youtubeCaptions,
    ...commonPlugins, playbackSpeedPresets, youtubeSpeedControl, youtubeFrameCapture, floatingTools,
    thumbnail, thumbnailTool, captionExport, captionTool, settingsTool, youtubeWebFullscreen, youtubeWebFullscreenButton],
  features: [
    ...commonFeatures,
    { id: thumbnail.id, label: 'Video thumbnail tools', defaultEnabled: true },
    { id: captionExport.id, label: 'Subtitle downloads', defaultEnabled: true },
    { id: youtubeWebFullscreen.id, label: 'Web fullscreen', defaultEnabled: true },
  ],
  speedStep: 0.25,
  showSpeedPanelSetting: true,
});
