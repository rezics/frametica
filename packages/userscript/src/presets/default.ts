import { html5Player } from '@frametica/plugins/html5-player';
import { definePreset } from '../preset';
import { commonFeatures, commonPlugins } from './shared';

export default definePreset({
  id: 'default',
  name: 'Frametica',
  match: ['https://*/*', 'http://*/*'],
  exclude: ['https://www.youtube.com/*'],
  plugins: [html5Player, ...commonPlugins],
  features: commonFeatures,
  speedStep: 0.25,
});
