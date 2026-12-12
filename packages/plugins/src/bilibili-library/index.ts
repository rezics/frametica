import type { Feature } from '@frametica/contracts';
import { nativeActions } from './actions';
import { postImages } from './gallery';
import { relatedLinks, watchLater } from './links';

export const features: readonly Feature[] = [watchLater, relatedLinks, nativeActions, postImages];
