import type { Feature } from '@frametica/contracts';
import { avatarPreview } from './avatar';
import { commentFeatures } from './comments';
import { danmakuFeatures } from './danmaku';
import { directSearch } from './direct-search';
import { displayFeatures } from './display';
import { downloadFeatures } from './downloads';
import { feedFeatures } from './feeds';
import { interactionFeatures } from './interactions';
import { linkFeatures } from './links';
import { liveFeatures } from './live';
import { customNavigation } from './navigation';
import { playbackFeatures } from './playback';

export const bilibiliEnhancements: readonly Feature[] = [
  ...playbackFeatures,
  ...interactionFeatures,
  ...danmakuFeatures,
  ...downloadFeatures,
  ...displayFeatures,
  customNavigation,
  directSearch,
  avatarPreview,
  ...feedFeatures,
  ...commentFeatures,
  ...linkFeatures,
  ...liveFeatures,
];
