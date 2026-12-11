import type { Feature } from '@frametica/contracts';
import { miniPlayer } from './mini';
import { playerKeys } from './shortcuts';

export const features: readonly Feature[] = [miniPlayer, playerKeys];
