import { navigation } from '@frametica/contracts';
import { toolsPanel } from '@frametica/ui/tools';
import { SquareArrowOutUpRight } from 'lucide-react';
import { main, feeds } from '../bilibili-enhancements/feature';
import { currentRoute } from '../bilibili-player/media';
import { choice, defineFeature, stylesheet, toggle } from '../sdk';
import { observeCards, userClick } from './observe';

const videoId = /^(?:BV1[a-zA-Z0-9]{9}|av[1-9]\d{0,17})$/;
const watchPath = /^\/(?:list\/watchlater|watchlater(?:\/list)?)\/?$/;
function siteUrl(href: string) {
  try {
    const url = new URL(href);
    if (url.origin === 'https://' + main && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

function directVideo(href: string) {
  const source = siteUrl(href);
  if (!source || !watchPath.test(source.pathname)) return;
  // Both the legacy hash route and the current list route are still shared by users.
  const legacy = source.hash.match(/^#\/(BV1[a-zA-Z0-9]{9}|av[1-9]\d{0,17})(?:\/p(\d+))?\/?$/);
  const params = source.searchParams;
  const id = legacy?.[1] ?? params.get('bvid') ?? 'av' + params.get('aid');
  if (!videoId.test(id)) return;
  const target = new URL('/video/' + id + '/', source);
  const part = legacy?.[2] ?? params.get('p') ?? params.get('page');
  if (part && /^[1-9]\d{0,4}$/.test(part)) target.searchParams.set('p', part);
  const time = params.get('t');
  if (time && /^\d{1,8}(?:\.\d{1,3})?$/.test(time)) target.searchParams.set('t', time);
  return target;
}

function videoLink(event: MouseEvent) {
  if (!event.isTrusted || event.defaultPrevented) return;
  const target = event.target;
  if (
    !(target instanceof Element) ||
    target.closest('button,[role="button"],[contenteditable],.watch-later,.bili-watch-later,.video-watchlater')
  )
    return;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (link && !link.hasAttribute('download')) return link;
}

function plainClick(event: MouseEvent) {
  return (
    event.type === 'click' && event.button === 0 && !event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey
  );
}

function open(url: URL, newTab: boolean) {
  if (newTab) window.open(url.href, '_blank', 'noopener,noreferrer');
  else location.assign(url.href);
}

export const watchLater = defineFeature({
  id: 'bilibili-watchlater-links',
  icon: 'clock',
  group: 'tools',
  hosts: [main, ...feeds],
  permissions: ['page.read', 'page.modify'],
  label: 'Watch Later video links',
  description:
    'Open Watch Later videos on their normal video page, retaining part numbers and timestamps. The list is unchanged.',
  zh: {
    label: '稍后再看直达',
    description: '点击稍后再看视频时进入普通播放页，保留链接中的分 P 与时间戳。不会更改列表。',
  },
  requires: [navigation, toolsPanel],
  settings: {
    target: choice('Open links in', '打开位置', [
      ['site', 'Follow the link target', '沿用链接打开方式'],
      ['new', 'A new tab', '新标签页'],
      ['same', 'This tab', '当前标签页'],
    ]),
    player: toggle('Add “Open video page” in the Watch Later player', '在稍后再看播放器工具中显示“普通播放页”'),
  },
  activate(ctx, o) {
    const intercept = (event: MouseEvent) => {
      const link = videoLink(event);
      if (!link) return;
      const dest = directVideo(link.href);
      if (!dest) return;
      if (plainClick(event)) {
        event.preventDefault();
        event.stopPropagation();
        open(dest, o.target === 'new' || (o.target === 'site' && link.target === '_blank'));
      } else {
        // Let the browser handle modifiers, middle click and the context menu.
        const original = link.getAttribute('href');
        link.href = dest.href;
        window.setTimeout(() => {
          if (original !== null && link.href === dest.href) link.setAttribute('href', original);
        }, 0);
      }
    };
    for (const type of ['click', 'auxclick', 'contextmenu'] as const)
      document.addEventListener(type, intercept, { signal: ctx.signal, capture: true });
    if (!o.player || location.hostname !== main) return;
    const panel = ctx.get(toolsPanel);
    const clicked = userClick(ctx.signal);
    let remove: (() => void) | undefined;
    const destination = () =>
      watchPath.test(location.pathname) ? (directVideo(location.href) ?? currentRoute()?.url) : undefined;
    const sync = () => {
      if (!destination()) {
        remove?.();
        remove = undefined;
      } else
        remove ??= panel.add({
          id: 'watchlater-video',
          label: 'Open video page',
          zh: '普通播放页',
          icon: <SquareArrowOutUpRight size={18} aria-hidden="true" />,
          open() {
            const url = destination();
            if (url && clicked()) open(url, o.target === 'new');
          },
        });
    };
    sync();
    ctx.onDispose(ctx.get(navigation).watch(sync));
    ctx.onDispose(() => remove?.());
    window.addEventListener('hashchange', sync, { signal: ctx.signal });
  },
});

const sidebar =
  '#reco_list,#recom_module,.recommend-list-v1,.r-con .rcmd-list,.playlist-container .recommend-list-container,.plp-r [class*="recommend_wrap"]';
const cards =
  ':is(' +
  sidebar +
  ') :is(.video-page-card-small,.video-page-card,.recommend-video-card,.remd-video-card,.video-card,[class*="RecommendItem_wrap"],[class*="recommend_item"],[class*="recommend-item"])';
const marker = 'data-frametica-opposite';
const titleSelector = '.title,.video-title,[class^="title_"],[class*="_title_"],[class*="recommend-title"]';

function playable(anchor: HTMLAnchorElement) {
  const url = siteUrl(anchor.href);
  if (!url || anchor.hasAttribute('download')) return;
  const path = url.pathname;
  if (
    videoId.test(path.match(/^\/video\/([^/]+)\/?$/)?.[1] ?? '') ||
    /^\/bangumi\/play\/(?:ss|ep)[1-9]\d*\/?$/.test(path)
  )
    return url;
}

export const relatedLinks = defineFeature({
  id: 'bilibili-related-links',
  icon: 'external',
  group: 'display',
  hosts: [main],
  localized: true,
  permissions: ['page.read', 'page.modify', 'page.style'],
  label: 'Related video links',
  description: 'Open related videos in a new tab, with a button by the title to use the other tab mode.',
  zh: {
    label: '推荐视频打开方式',
    description: '让播放页右侧推荐在新标签页打开，也可保留原方式。标题旁的按钮用另一种方式打开。',
  },
  settings: {
    mode: choice('Default behavior', '默认打开方式', [
      ['new', 'Open a new tab', '新标签页打开'],
      ['site', 'Keep existing behavior', '沿用原打开方式'],
    ]),
    button: choice('Alternate action', '反向打开按钮', [
      ['hover', 'On hover or focus', '悬停或聚焦时显示'],
      ['always', 'Always visible', '始终显示'],
      ['none', 'Hide', '隐藏'],
    ]),
  },
  activate(ctx, o, zh) {
    const signal = ctx.signal;
    if (o.mode === 'new')
      document.addEventListener(
        'click',
        (event) => {
          if (!plainClick(event)) return;
          const link = videoLink(event);
          if (!link || !link.closest(sidebar)) return;
          const url = playable(link);
          if (!url) return;
          event.preventDefault();
          event.stopPropagation();
          open(url, true);
        },
        { signal, capture: true },
      );
    if (o.button === 'none') return;
    stylesheet(
      signal,
      '[data-frametica-opposite]{float:right;position:relative;z-index:2;display:grid;place-items:center;padding:0;margin:0 0 2px 4px;' +
        'width:24px;height:24px;border:0;border-radius:6px;cursor:pointer;font:500 16px/1 system-ui;color:var(--text2,#61666d);background:var(--graph_bg_regular,#f1f2f3)}' +
        '[data-frametica-opposite]:is(:hover,:focus-visible){color:var(--brand_blue,#00aeec);background:rgb(0 174 236 / .1)}' +
        (o.button === 'hover'
          ? '@media(hover:hover){[data-frametica-opposite]{opacity:0}' +
            cards +
            ':is(:hover,:focus-within) [data-frametica-opposite]{opacity:1}}'
          : ''),
    );
    const targets = new WeakMap<HTMLElement, HTMLAnchorElement>();
    observeCards(signal, cards, ['href', 'target'], (card) => {
      const title = card.querySelector<HTMLElement>(titleSelector);
      const anchor = title?.closest<HTMLAnchorElement>('a[href]') ?? title?.querySelector<HTMLAnchorElement>('a[href]');
      const existing = card.querySelector<HTMLButtonElement>('[' + marker + ']');
      if (!title || !anchor || !card.contains(anchor) || anchor === card || !playable(anchor)) {
        existing?.remove();
        return;
      }
      const button = existing ?? document.createElement('button');
      const newTab = o.mode === 'site' && anchor.target !== '_blank';
      const label = newTab
        ? zh
          ? '在新标签页打开'
          : 'Open in a new tab'
        : zh
          ? '在当前标签页打开'
          : 'Open in this tab';
      if (button.title !== label) {
        button.type = 'button';
        button.setAttribute(marker, '');
        button.title = label;
        button.setAttribute('aria-label', label);
        button.textContent = newTab ? '↗' : '↳';
      }
      targets.set(button, anchor);
      const before = anchor.contains(title) ? anchor : title;
      if (button.nextElementSibling !== before) before.before(button);
    });
    document.addEventListener(
      'click',
      (event) => {
        if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || !(event.target instanceof HTMLElement))
          return;
        const anchor = targets.get(event.target);
        if (!anchor || !anchor.isConnected || !anchor.closest(sidebar)) return;
        const url = playable(anchor);
        if (!url) return;
        event.preventDefault();
        event.stopPropagation();
        open(url, o.mode === 'site' && anchor.target !== '_blank');
      },
      { signal, capture: true },
    );
    ctx.onDispose(() => document.querySelectorAll('[' + marker + ']').forEach((el) => el.remove()));
  },
});
