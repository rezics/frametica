import { createShareCard } from '../shared/share-card';
import { readShareCardDetails } from './metadata';

export const youtubeShareCard = createShareCard(
  'youtube',
  { name: 'YouTube', accent: '#ff0033' },
  readShareCardDetails,
);
