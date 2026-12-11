import type { Feature } from '@frametica/contracts';
import { commentFeatures } from './comments';
import { danmakuFeatures } from './danmaku';
import { displayFeatures } from './display';
import { downloadFeatures } from './downloads';
import { feedFeatures } from './feeds';
import { interactionFeatures } from './interactions';
import { linkFeatures } from './links';
import { liveFeatures } from './live';
import { playbackFeatures } from './playback';

export const bilibiliEnhancements: readonly Feature[] = [
  ...playbackFeatures,
  ...interactionFeatures,
  ...danmakuFeatures,
  ...downloadFeatures,
  ...displayFeatures,
  ...feedFeatures,
  ...commentFeatures,
  ...linkFeatures,
  ...liveFeatures,
];
