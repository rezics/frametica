import type { Feature } from '@frametica/contracts';
import { speedChooser } from './speed';
import { transform } from './transform';
import { abLoop, frameStep } from './transport';
import { pictureInPicture, sleepTimer } from './utilities';

export const playbackTools: readonly Feature[] = [
  transform,
  abLoop,
  frameStep,
  sleepTimer,
  pictureInPicture,
  speedChooser,
];
