import { thumbnail } from '@frametica/plugins/thumbnail';
import { thumbnailControls } from '@frametica/plugins/thumbnail-controls';
import { youtubeNavigation } from '@frametica/plugins/youtube-navigation';
import { youtubePlayer } from '@frametica/plugins/youtube-player';
import { youtubeThumbnailProvider } from '@frametica/plugins/youtube-thumbnail-provider';
import { youtubeToolbarSlots } from '@frametica/plugins/youtube-toolbar-slots';
import { definePreset } from '../preset';
import { commonFeatures, commonPlugins } from './shared';

export default definePreset({
  id: 'youtube',
  name: 'Frametica for YouTube',
  match: ['https://www.youtube.com/*'],
  plugins: [youtubeNavigation, youtubePlayer, youtubeToolbarSlots, youtubeThumbnailProvider,
    ...commonPlugins, thumbnail, thumbnailControls],
  features: [...commonFeatures, { id: thumbnail.id, label: 'Video thumbnail tools', defaultEnabled: true }],
  speedStep: 0.25,
});
