import { toolsPanel } from '@frametica/ui/tools';
import { Clock3, Star } from 'lucide-react';
import { main } from '../bilibili-enhancements/feature';
import { currentRoute } from '../bilibili-player/media';
import { defineFeature, toggle } from '../sdk';
import { userClick } from './observe';

const favorites =
  '.video-toolbar-container .video-fav, .video-toolbar .collect, .video-toolbar-module .fav-box, .video-toolbar-v1 .collect';
const queue =
  '.video-tool-more-dropdown .video-watchlater, .video-toolbar-container .video-watchlater, .video-toolbar .watch-later, .video-toolbar-v1 .watch-later';

export const nativeActions = defineFeature({
  id: 'bilibili-library-actions',
  icon: 'bookmark',
  group: 'tools',
  hosts: [main],
  requires: [toolsPanel],
  permissions: ['page.read', 'page.modify'],
  localized: true,
  label: 'Favorites and Watch Later',
  description:
    'Use Bilibili’s native Favorites dialog and Watch Later action from the tools menu. Sign-in and confirmation stay on Bilibili.',
  zh: {
    label: '收藏与稍后再看',
    description: '从工具栏调用 B 站原生收藏面板和加入稍后再看按钮，登录与确认由 B 站处理。',
  },
  settings: {
    favorites: toggle('Show the Favorites dialog shortcut', '显示收藏面板入口'),
    later: toggle('Show the Watch Later shortcut', '显示加入稍后再看入口'),
  },
  activate(ctx, o, zh) {
    const panel = ctx.get(toolsPanel);
    const clicked = userClick(ctx.signal);
    const feedback = document.createElement('div');
    feedback.setAttribute('role', 'status');
    feedback.style.cssText =
      'position:fixed;left:50%;bottom:36px;transform:translateX(-50%);background:#12151dea;color:white;border-radius:9px;padding:10px 14px;z-index:2147483010;font:14px/1.5 system-ui,sans-serif;pointer-events:none';
    let timer = 0;
    const hide = () => {
      clearTimeout(timer);
      feedback.remove();
    };
    const message = (text: string) => {
      feedback.textContent = text;
      document.body.append(feedback);
      clearTimeout(timer);
      timer = window.setTimeout(hide, 3200);
    };
    ctx.onDispose(hide);
    function invoke(later: boolean) {
      if (!clicked() || !currentRoute()) return;
      hide();
      const control = document.querySelector<HTMLElement>(later ? queue : favorites);
      if (!control || control.matches(':disabled,[aria-disabled="true"],.disabled') || control.closest('a[href]')) {
        message(
          later
            ? zh
              ? '请在视频的更多菜单中选择稍后再看。'
              : 'Choose Watch Later from the video’s More menu.'
            : zh
              ? '当前页面没有可用的收藏面板。'
              : 'Favorites are unavailable on this page.',
        );
        return;
      }
      const text = [control.title, control.ariaLabel, control.textContent].join(' ');
      if (
        /取消|移除|移出|删除|remove|delete|unfavou?rite/i.test(text) ||
        (later && (/已加入|已添加|already added/i.test(text) || control.matches('.active,.on,[aria-pressed="true"]')))
      ) {
        message(
          later
            ? zh
              ? '视频已在稍后再看列表。'
              : 'Already in Watch Later.'
            : zh
              ? '请使用页面上的收藏菜单进行更改。'
              : 'Use the page’s Favorites menu to make changes.',
        );
        return;
      }
      // This is reached only from the user’s tool command. Account state stays with the site.
      control.click();
    }
    if (o.favorites)
      ctx.onDispose(
        panel.add({
          id: 'bilibili-favorite-dialog',
          label: 'Favorites dialog',
          zh: '收藏面板',
          icon: <Star size={18} aria-hidden="true" />,
          open: () => invoke(false),
        }),
      );
    if (o.later)
      ctx.onDispose(
        panel.add({
          id: 'bilibili-watch-later',
          label: 'Add to Watch Later',
          zh: '加入稍后再看',
          icon: <Clock3 size={18} aria-hidden="true" />,
          open: () => invoke(true),
        }),
      );
  },
});
