import type { Feature, Site } from '@frametica/contracts';
import type { Plugin } from '@frametica/core';
import { floatingTools } from '@frametica/plugins/floating-tools';
import { frameCapture } from '@frametica/plugins/frame-capture';
import { frameGalleryState } from '@frametica/plugins/frame-gallery';
import { frameGalleryView } from '@frametica/plugins/frame-gallery-view';
import { createPlaybackSpeed } from '@frametica/plugins/playback-speed';
import { settingsPanel } from '@frametica/plugins/settings-panel';
import { settingsTool } from '@frametica/plugins/settings-tool';
import { shortcutRegistry } from '@frametica/plugins/shortcuts';
import { playbackSpeedPresets } from '@frametica/plugins/speed-presets';

export const commonServices = [shortcutRegistry, playbackSpeedPresets, floatingTools, settingsPanel, settingsTool];

export function commonFeatures(site: Site, speedUI: Plugin, captureUI: Plugin): Feature[] {
  return [
    {
      id: 'playback-speed',
      icon: 'gauge',
      label: 'Playback speed controls',
      group: 'playback',
      defaultEnabled: true,
      description: 'Adjust playback and manage your saved speeds.',
      zh: { label: '播放倍速', description: '调整播放速度和倍速预设。' },
      permissions: ['player.control'],
      settings:
        site === 'youtube'
          ? {
              speedPanel: {
                type: 'select',
                label: 'Default playback speed panel',
                zh: '默认倍速面板',
                default: 'native',
                options: [
                  { value: 'native', label: 'YouTube native', zh: 'YouTube 原生' },
                  { value: 'advanced', label: 'Advanced', zh: '高级模式' },
                ],
              },
            }
          : {
              speedStep: {
                type: 'number',
                label: 'Speed step',
                zh: '倍速步长',
                default: 0.25,
                min: 0.05,
                max: 1,
                step: 0.01,
              },
            },
      plugins: [
        createPlaybackSpeed(site === 'bilibili' ? { up: 'Shift+arrowup', down: 'Shift+arrowdown' } : undefined),
        speedUI,
      ],
    },
    {
      id: frameCapture.id,
      icon: 'camera',
      label: 'Video screenshots',
      group: 'tools',
      defaultEnabled: true,
      description: 'Keep video frames in the screenshot gallery and export them as PNGs.',
      zh: { label: '视频截图', description: '截取视频画面，放入图库并导出 PNG 或 ZIP。' },
      permissions: ['player.capture', 'clipboard.write', 'downloads'],
      plugins: [frameCapture, frameGalleryState, frameGalleryView, captureUI],
    },
  ];
}

export function videoFeatures(
  site: 'bilibili' | 'youtube',
  cover: readonly Plugin[],
  subtitles: readonly Plugin[],
  card: Plugin,
  fullscreen: readonly Plugin[],
): Feature[] {
  const access = ['player.read', 'downloads', 'clipboard.write', ...(site === 'bilibili' ? ['network.bilibili'] : [])];
  return [
    {
      id: 'thumbnail',
      icon: 'image',
      label: 'Video thumbnail tools',
      group: 'tools',
      defaultEnabled: true,
      description: 'Preview the cover, open the image, or copy its link.',
      zh: { label: '封面预览', description: '查看、下载原图或复制封面链接。' },
      permissions: access,
      plugins: cover,
    },
    {
      id: 'caption-export',
      icon: 'captions',
      label: 'Subtitle downloads',
      group: 'tools',
      defaultEnabled: true,
      description: 'Search, copy and export subtitles as VTT, SRT or plain text.',
      zh: { label: '字幕导出', description: '搜索、复制字幕，导出 VTT、SRT 或纯文本。' },
      permissions: access,
      plugins: subtitles,
    },
    {
      id: card.id,
      icon: 'share',
      label: 'Video share cards',
      group: 'tools',
      defaultEnabled: true,
      description: 'Copy or download a PNG card for the current video.',
      zh: { label: '视频分享卡片', description: '将视频封面、标题与作者合成一张可分享的图片。' },
      dependencies: ['thumbnail'],
      permissions: ['player.read', 'downloads', 'clipboard.write'],
      plugins: [card],
    },
    {
      id: site + '-web-fullscreen',
      icon: 'maximize',
      label: 'Web fullscreen',
      group: 'display',
      defaultEnabled: true,
      description: 'Fill the browser viewport from the player controls.',
      zh: { label: '网页全屏', description: '用 W 键进入或切换网页全屏，按 Esc 退出。' },
      permissions: ['page.style'],
      plugins: fullscreen,
    },
  ];
}
