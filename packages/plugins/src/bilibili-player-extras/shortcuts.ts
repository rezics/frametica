import { playerView, shortcuts } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { defineFeature } from '../sdk';

export function acceptingInput() {
  let focus = document.activeElement;
  while (focus?.shadowRoot?.activeElement) focus = focus.shadowRoot.activeElement;
  return Boolean(
    focus?.closest(
      'input,textarea,select,[role="slider"],[role="textbox"],[contenteditable]:not([contenteditable="false"])',
    ),
  );
}

function control(root: HTMLElement, selector: string) {
  const target = root.querySelector<HTMLElement>(selector);
  return target && !target.closest(':disabled,[aria-disabled="true"],[hidden],.bpx-state-disabled')
    ? target
    : undefined;
}
function danmaku({ root }: Player) {
  return control(
    root,
    '.bpx-player-dm-switch input[type=checkbox], .bilibili-player-video-danmaku-switch input, .bpx-player-dm-switch [role=switch]',
  );
}
function subtitle({ root }: Player, last: WeakMap<HTMLElement, HTMLElement>) {
  const menu = root.querySelector<HTMLElement>('.bpx-player-ctrl-subtitle');
  if (!menu) return control(root, '.bilibili-player-video-btn-subtitle');
  const close = control(menu, '.bpx-player-ctrl-subtitle-close-switch');
  const choices = menu.querySelector<HTMLElement>('.bpx-player-ctrl-subtitle-major') ?? menu;
  const languages = [...choices.querySelectorAll<HTMLElement>('.bpx-player-ctrl-subtitle-language-item')].filter(
    (item) => !item.closest(':disabled,[aria-disabled="true"],[hidden],.bpx-state-disabled'),
  );
  if (!close || !languages.length) return;
  const active = languages.find((item) => item.classList.contains('bpx-state-active'));
  if (!close.classList.contains('bpx-state-active') && active) {
    last.set(menu, active);
    return close;
  }
  return active ?? languages.find((item) => item === last.get(menu)) ?? languages[0];
}
function wide({ root }: Player) {
  if (
    root.matches('[data-frametica-mini-player]') ||
    root.querySelector('[data-frametica-mini-player],.bpx-player-container[data-screen=mini]')
  )
    return;
  return control(root, '.bpx-player-ctrl-wide, .bilibili-player-video-btn-widescreen');
}

export const playerKeys = defineFeature({
  id: 'bilibili-player-keys',
  icon: 'keys',
  hosts: ['www.bilibili.com'],
  group: 'playback',
  label: 'Player shortcuts',
  description: 'Use Alt+0 to jump to the start. Alt+B, Alt+C and Alt+W toggle danmaku, subtitles and wide mode.',
  zh: {
    label: '播放器快捷操作',
    description: 'Alt+0 回到开头，Alt+B 切换弹幕，Alt+C 切换字幕，Alt+W 切换宽屏。可在快捷键设置中修改。',
  },
  permissions: ['player.control'],
  requires: [shortcuts, playerView],
  activate(ctx) {
    const keys = ctx.get(shortcuts);
    const view = ctx.get(playerView);
    const lastSubtitle = new WeakMap<HTMLElement, HTMLElement>();
    ctx.onDispose(
      keys.register({
        id: 'bilibili.jump-start',
        label: 'Jump to start',
        zh: '回到视频开头',
        defaults: ['Alt+0'],
        when: () => !acceptingInput(),
        run: (player) => player.seek(0),
      }),
    );
    for (const [id, label, zh, key, button] of [
      ['danmaku', 'Toggle danmaku', '切换弹幕', 'b', danmaku],
      ['subtitles', 'Toggle subtitles', '切换字幕', 'c', (player: Player) => subtitle(player, lastSubtitle)],
      ['wide', 'Toggle wide mode', '切换宽屏', 'w', wide],
    ] as const) {
      ctx.onDispose(
        keys.register({
          id: 'bilibili.toggle-' + id,
          label,
          zh,
          defaults: ['Alt+' + key],
          when: (player) =>
            !acceptingInput() &&
            (id !== 'wide' || ['normal', 'theater'].includes(view.mode())) &&
            Boolean(button(player)),
          run: (player) => button(player)?.click(),
        }),
      );
    }
  },
});
