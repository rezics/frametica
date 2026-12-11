import { playerView, shortcuts } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { youtubePageWindow } from '../shared/youtube-page';

const chapterModifier = navigator.platform.startsWith('Mac') ? 'Alt' : 'Ctrl';
const nativeActions = [
  { id: 'play-pause', label: 'Play / pause', zh: '播放或暂停', keys: ['k', 'Space'] },
  { id: 'mute', label: 'Mute / unmute', zh: '静音或取消静音', keys: ['m'] },
  { id: 'back-10', label: 'Back 10 seconds', zh: '快退 10 秒', keys: ['j'], repeat: true },
  { id: 'forward-10', label: 'Forward 10 seconds', zh: '快进 10 秒', keys: ['l'], repeat: true },
  { id: 'back-5', label: 'Back 5 seconds', zh: '快退 5 秒', keys: ['arrowleft'], repeat: true },
  { id: 'forward-5', label: 'Forward 5 seconds', zh: '快进 5 秒', keys: ['arrowright'], repeat: true },
  { id: 'previous-chapter', label: 'Previous chapter', zh: '上一章', keys: [`${chapterModifier}+arrowleft`] },
  { id: 'next-chapter', label: 'Next chapter', zh: '下一章', keys: [`${chapterModifier}+arrowright`] },
  { id: 'previous-frame', label: 'Previous frame when paused', zh: '暂停时查看上一帧', keys: [','], repeat: true },
  { id: 'next-frame', label: 'Next frame when paused', zh: '暂停时查看下一帧', keys: ['.'], repeat: true },
  { id: 'slower', label: 'Decrease YouTube playback speed', zh: '降低 YouTube 播放速度', keys: ['<'] },
  { id: 'faster', label: 'Increase YouTube playback speed', zh: '提高 YouTube 播放速度', keys: ['>'] },
  { id: 'start', label: 'Seek to start', zh: '跳到开头', keys: ['0', 'home'] },
  { id: 'end', label: 'Seek to end', zh: '跳到结尾', keys: ['end'] },
  { id: 'volume-up', label: 'Volume up', zh: '增大音量', keys: ['arrowup'], repeat: true },
  { id: 'volume-down', label: 'Volume down', zh: '减小音量', keys: ['arrowdown'], repeat: true },
  ...Array.from({ length: 9 }, (_, index) => ({
    id: `seek-${index + 1}`,
    label: `Seek to ${(index + 1) * 10}%`,
    zh: `跳到 ${(index + 1) * 10}%`,
    keys: [String(index + 1)],
  })),
  { id: 'search', label: 'Focus YouTube search', zh: '聚焦 YouTube 搜索框', keys: ['/'] },
  { id: 'fullscreen', label: 'YouTube fullscreen', zh: 'YouTube 全屏', keys: ['f'] },
  { id: 'captions', label: 'Toggle captions', zh: '开关字幕', keys: ['c'] },
  { id: 'previous-video', label: 'Previous video', zh: '上一个视频', keys: ['Shift+p'] },
  { id: 'next-video', label: 'Next video', zh: '下一个视频', keys: ['Shift+n'] },
  { id: 'miniplayer', label: 'Open miniplayer', zh: '打开迷你播放器', keys: ['i'] },
  { id: 'help', label: 'Open YouTube shortcut help', zh: '打开 YouTube 快捷键帮助', keys: ['?'] },
] as const;

const specialKeys: Readonly<Record<string, readonly [string, string, number]>> = {
  Space: [' ', 'Space', 32],
  arrowleft: ['ArrowLeft', 'ArrowLeft', 37],
  arrowup: ['ArrowUp', 'ArrowUp', 38],
  arrowright: ['ArrowRight', 'ArrowRight', 39],
  arrowdown: ['ArrowDown', 'ArrowDown', 40],
  home: ['Home', 'Home', 36],
  end: ['End', 'End', 35],
  ',': [',', 'Comma', 188],
  '<': ['<', 'Comma', 188],
  '.': ['.', 'Period', 190],
  '>': ['>', 'Period', 190],
  '/': ['/', 'Slash', 191],
  '?': ['?', 'Slash', 191],
};

function dispatchNativeKey(player: Player, binding: string, original: KeyboardEvent) {
  const [base = '', ...modifiers] = binding.split('+').reverse();
  const shiftKey = modifiers.includes('Shift') || '<>?'.includes(base);
  const [key, code, keyCode] = specialKeys[base] ?? [
    shiftKey ? base.toUpperCase() : base,
    /^[0-9]$/.test(base) ? `Digit${base}` : `Key${base.toUpperCase()}`,
    base.toUpperCase().charCodeAt(0),
  ];
  const options = {
    key,
    code,
    keyCode,
    which: keyCode,
    ctrlKey: modifiers.includes('Ctrl'),
    altKey: modifiers.includes('Alt'),
    shiftKey,
    repeat: original.repeat,
    bubbles: true,
    cancelable: true,
    composed: true,
  };
  const focus = original.target;
  const target = focus instanceof Node && player.root.contains(focus) ? focus : player.root;
  // Forward the key synchronously so a native fullscreen request can use the original user activation.
  target.dispatchEvent(new KeyboardEvent('keydown', options));
  target.dispatchEvent(new KeyboardEvent('keyup', { ...options, repeat: false }));
}

interface ButtonModel extends HTMLElement {
  data?: {
    iconName?: string;
    onTap?: {
      serialCommand?: {
        commands?: readonly {
          innertubeCommand?: {
            showSheetCommand?: {
              panelLoadingStrategy?: { requestTemplate?: { panelId?: string } };
            };
          };
        }[];
      };
    };
  };
}

function playlistPicker() {
  const page = youtubePageWindow().document;
  for (const model of page.querySelectorAll<ButtonModel>('ytd-watch-metadata #actions button-view-model')) {
    if (model.data?.iconName !== 'PLAYLIST_ADD') continue;
    // Match the playlist chooser command so a save shortcut never executes a direct playlist edit.
    const opensPicker = model.data.onTap?.serialCommand?.commands?.some(
      (command) =>
        command.innertubeCommand?.showSheetCommand?.panelLoadingStrategy?.requestTemplate?.panelId ===
        'PAadd_to_playlist',
    );
    const button = model.querySelector<HTMLButtonElement>('button');
    if (opensPicker && button && !button.disabled && button.getClientRects().length) return button;
  }
}

export const youtubeShortcuts = definePlugin({
  id: 'youtube-shortcuts',
  requires: [playerView, shortcuts],
  activate(ctx) {
    const registry = ctx.get(shortcuts);
    const view = ctx.get(playerView);
    for (const action of nativeActions) {
      ctx.onDispose(
        registry.register({
          id: `youtube.${action.id}`,
          label: action.label,
          zh: action.zh,
          native: true,
          defaults: action.keys,
          repeat: 'repeat' in action && action.repeat,
          run(player, _binding, event) {
            // The first key is the canonical action. For example, K works without seek-bar focus.
            const key = action.keys[0];
            if (key) dispatchNativeKey(player, key, event);
          },
        }),
      );
    }
    ctx.onDispose(
      registry.register({
        id: 'youtube.open-playlist-picker',
        label: 'Open Save to playlist',
        zh: '打开保存到播放列表菜单',
        defaults: ['s'],
        when: () => (view.mode() === 'normal' || view.mode() === 'theater') && Boolean(playlistPicker()),
        run: () => playlistPicker()?.click(),
      }),
    );
  },
});
