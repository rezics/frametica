import { bilibiliEnhancements } from '@frametica/plugins/bilibili-enhancements';
import {
  bilibiliPlayer,
  bilibiliToolbar,
  bilibiliCaptions,
  bilibiliCaptionTool,
  bilibiliVideoInfo,
  bilibiliShareCard,
  bilibiliWebFullscreen,
  bilibiliSpeedMenu,
} from '@frametica/plugins/bilibili-player';
import { captionExport } from '@frametica/plugins/caption-export';
import { floatingToolbarSlots } from '@frametica/plugins/floating-toolbar-slots';
import { frameCaptureButton } from '@frametica/plugins/frame-capture-button';
import { playbackSpeedControls } from '@frametica/plugins/playback-speed-controls';
import { thumbnail } from '@frametica/plugins/thumbnail';
import { thumbnailTool } from '@frametica/plugins/thumbnail-tool';
import { toolbarRegistry } from '@frametica/plugins/toolbar-registry';
import { toolbarRenderer } from '@frametica/plugins/toolbar-renderer';
import { definePreset } from '../preset';
import { commonFeatures, commonServices, videoFeatures } from './shared';
import metadata from './metadata.json';

export default definePreset({
  ...metadata.bilibili,
  id: 'bilibili',
  services: [
    bilibiliPlayer,
    ...commonServices,
    toolbarRegistry,
    toolbarRenderer,
    floatingToolbarSlots,
    bilibiliToolbar,
    bilibiliSpeedMenu,
  ],
  features: [
    ...commonFeatures('bilibili', playbackSpeedControls, frameCaptureButton),
    ...videoFeatures(
      'bilibili',
      [thumbnail, thumbnailTool],
      [bilibiliCaptions, captionExport, bilibiliCaptionTool],
      bilibiliShareCard,
      [bilibiliWebFullscreen],
    ),
    {
      id: bilibiliVideoInfo.id,
      label: 'Video information',
      description: 'View metadata and copy a clean or timestamped link.',
      zh: { label: '视频信息', description: '查看视频信息，复制干净链接或当前时间点链接。' },
      group: 'tools',
      defaultEnabled: true,
      plugins: [bilibiliVideoInfo],
      permissions: ['player.read', 'clipboard.write', 'network.bilibili'],
    },
    ...bilibiliEnhancements,
  ],
});
