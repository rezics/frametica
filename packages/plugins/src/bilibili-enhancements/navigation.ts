import { onNextFrame } from '../shared/dom';
import { choice, enhancement, feeds, hide, main, numberField, stylesheet, toggle } from './feature';

type Link = { label: string; href: string };
const home = 'https://www.bilibili.com';
const allowed = new Set([
  main,
  ...feeds,
  'live.bilibili.com',
  'member.bilibili.com',
  'message.bilibili.com',
  'search.bilibili.com',
]);
const defaults = 'home,watchlater,popular,rank,anime,live,history,feeds,messages,creator';
const destinations: Record<string, [string, string, string]> = {
  home: ['Home', '首页', home + '/'],
  watchlater: ['Watch later', '稍后再看', home + '/watchlater/list'],
  popular: ['Popular', '热门', home + '/v/popular/all'],
  rank: ['Rankings', '排行榜', home + '/v/popular/rank/all'],
  anime: ['Anime', '番剧', home + '/anime/'],
  live: ['Live', '直播', 'https://live.bilibili.com/'],
  history: ['History', '历史', home + '/history'],
  feeds: ['Posts', '动态', 'https://t.bilibili.com/'],
  messages: ['Messages', '消息', 'https://message.bilibili.com/'],
  creator: ['Creator center', '创作中心', 'https://member.bilibili.com/'],
};

function entry(value: string, zh: boolean): Link | undefined {
  const id = value.toLowerCase();
  const link = Object.hasOwn(destinations, id)
    ? destinations[id]
    : Object.values(destinations).find(([label, chinese]) => label.toLowerCase() === id || chinese === value);
  if (link) return { label: zh ? link[1] : link[0], href: link[2] };
  const [, label, address] = value.match(/^(.{1,24}?)\s+(https:\/\/\S+|\/(?!\/)\S*)$/u) ?? [];
  if (!label || !address) return;
  try {
    const url = new URL(address, home);
    if (!allowed.has(url.hostname) || url.protocol !== 'https:' || url.port || url.username || url.password) return;
    return { label, href: url.href };
  } catch {
    return;
  }
}

function shortcuts(text: string, zh: boolean) {
  const list: Link[] = [];
  for (const line of text.split(/[\n,，、]/)) {
    const link = entry(line.trim(), zh);
    if (link && !list.some((item) => item.href === link.href)) list.push(link);
    if (list.length >= 24) break;
  }
  return list;
}

const headerStyles = `
  .bili-header .left-entry > [data-frametica-nav] {
    display:flex; align-items:center; white-space:nowrap; gap:2px; font:500 14px/1.4 system-ui,sans-serif;
    color:inherit; flex-shrink:0; min-width:0;
  }
  .bili-header .left-entry > [data-frametica-nav="compact"] ~ .left-entry-main {display:none!important}
  .bili-header [data-frametica-nav] :is(a,button), [data-frametica-links] a {
    color:inherit; display:block; text-decoration:none; padding:7px 9px; border:0; border-radius:7px;
    background:transparent; cursor:pointer; font:inherit; white-space:nowrap;
  }
  .bili-header [data-frametica-nav] :is(a,button):hover, [data-frametica-links] a:hover {
    color:var(--brand_blue,#00aeec);background:rgb(0 174 236 / .09)
  }
  .bili-header [data-frametica-nav] a {max-width:96px;overflow:hidden;text-overflow:ellipsis}
  .bili-header [data-frametica-nav] button::after {
    content:'';display:inline-block;width:5px;height:5px;margin:0 1px 3px 8px;
    border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg)
  }
  .bili-header [data-frametica-nav] button[aria-expanded="true"]::after {
    margin-bottom:0;transform:rotate(-135deg)
  }
  .bili-header [data-frametica-nav] :focus-visible, [data-frametica-links] a:focus-visible {
    outline:2px solid var(--brand_blue,#00aeec);outline-offset:-2px
  }
  [data-frametica-links] {
    position:fixed; z-index:2147482750; display:grid; border-radius:12px; padding:6px;
    min-width:152px; width:max-content; max-width:calc(100vw - 16px); max-height:min(480px,75vh);
    overflow:auto; box-sizing:border-box; background:var(--bg1_float,var(--bg1,#fff));
    color:var(--text1,#18191c); border:1px solid var(--line_regular,#e3e5e7); box-shadow:0 10px 30px rgb(0 0 0 / .14);
    font:400 14px/1.5 system-ui,sans-serif
  }
  [data-frametica-links] a {white-space:normal;overflow-wrap:anywhere}
`;

const container = '.bili-header .left-entry > .left-entry-main';

// Keep native search, login state, messages and profile popovers in their original DOM.
export const customNavigation = enhancement({
  id: 'bilibili-navbar',
  icon: 'navigation',
  hosts: [main, ...feeds],
  group: 'display',
  permissions: ['page.modify', 'page.style'],
  localized: true,
  label: 'Custom navigation',
  description:
    'Customize the header’s left side. Sort shortcuts by key, or put a name and a Bilibili URL on each line.',
  zh: { label: '自定义导航栏', description: '保留原生搜索和账号菜单。调整左侧入口的顺序，或每行输入“名称 站内链接”。' },
  settings: {
    layout: choice('Left navigation', '左侧导航', [
      ['compact', 'Replace with shortcuts', '使用自定义入口'],
      ['menu', 'Add a shortcuts menu', '只添加快捷菜单'],
    ]),
    links: {
      type: 'text',
      label: 'Shortcuts (keys or one name and URL per line)',
      zh: '快捷入口（支持“首页、稍后再看”等名称，用逗号或换行分隔）',
      multiline: true,
      default: defaults,
      placeholder: 'watchlater,history,feeds',
    },
    count: numberField('Visible shortcuts on wide screens', '宽屏下直接显示的入口数', 3, 0, 6),
    newTab: toggle('Open in a new tab', '在新标签页打开', false),
    vip: toggle('Hide Premium', '隐藏大会员入口', false),
    upload: toggle('Hide upload', '隐藏投稿入口', false),
    history: toggle('Hide native History', '隐藏右侧历史入口', false),
    feeds: toggle('Hide native Posts', '隐藏右侧动态入口', false),
    favorites: toggle('Hide native Favorites', '隐藏右侧收藏入口', false),
    messages: toggle('Hide native Messages', '隐藏右侧消息入口', false),
  },
  activate(ctx, o, zh) {
    const links = shortcuts(o.links, zh);
    if (!links.length) links.push(...shortcuts(defaults, zh));
    const right = '.bili-header .right-entry > .right-entry__main > .right-entry__item.';
    stylesheet(
      ctx.signal,
      headerStyles +
        hide(
          o.vip && right + 'vip-entry',
          o.upload && right + 'right-upload-entry',
          o.history && right + 'history-entry',
          o.feeds && right + 'dynamic-entry',
          o.favorites && right + 'favorite-entry',
          o.messages && right + 'message-entry',
        ),
    );
    const label = zh ? '快捷导航' : 'Quick navigation';
    const menu = document.createElement('nav');
    menu.dataset.frameticaLinks = '';
    menu.setAttribute('aria-label', zh ? '更多站内入口' : 'More destinations');
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', label);
    nav.dataset.frameticaNav = o.layout;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false');
    const close = () => {
      if (!menu.isConnected && trigger.getAttribute('aria-expanded') === 'false') return;
      menu.remove();
      trigger.setAttribute('aria-expanded', 'false');
    };
    function open() {
      document.body.append(menu);
      trigger.setAttribute('aria-expanded', 'true');
      const rect = trigger.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(rect.bottom + 8, innerHeight - menu.offsetHeight - 8)) + 'px';
      menu.querySelector('a')?.focus({ preventScroll: true });
    }
    trigger.addEventListener('click', () => (menu.isConnected ? close() : open()));
    menu.addEventListener('click', close);
    let previous = -1;
    let mounted: HTMLElement | null = null;
    function sync() {
      const original = document.querySelector<HTMLElement>(container);
      mounted = original;
      if (!original) {
        close();
        nav.remove();
        return;
      }
      if (nav.nextElementSibling !== original) {
        close();
        original.before(nav);
      }
      const max = innerWidth < 1050 ? 0 : innerWidth < 1360 ? 2 : innerWidth < 1610 ? 4 : 6;
      const count = o.layout === 'menu' ? 0 : Math.min(max, Math.trunc(o.count));
      if (previous === count) return;
      previous = count;
      close();
      nav.replaceChildren();
      menu.replaceChildren();
      for (const [i, link] of links.entries()) {
        const anchor = document.createElement('a');
        anchor.textContent = link.label;
        anchor.href = link.href;
        if (i < count) anchor.title = link.label;
        if (o.newTab) {
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
        }
        (i < count ? nav : menu).append(anchor);
      }
      if (menu.childElementCount) {
        trigger.textContent = count > 0 ? (zh ? '更多' : 'More') : label;
        nav.append(trigger);
      }
    }
    const signal = ctx.signal;
    const schedule = onNextFrame(sync, signal);
    const observer = new MutationObserver((records) => {
      if (mounted) {
        if (!nav.isConnected || !mounted.isConnected || nav.nextElementSibling !== mounted) schedule();
        return;
      }
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node instanceof Element && (node.matches(container) || node.querySelector(container))) {
            schedule();
            return;
          }
        }
    });
    const outside = (e: Event) => {
      if (menu.isConnected && e.target instanceof Node && !menu.contains(e.target) && e.target !== trigger) close();
    };
    document.addEventListener('pointerdown', outside, { signal });
    document.addEventListener('focusin', outside, { signal });
    document.addEventListener(
      'keydown',
      (event) => {
        if (menu.isConnected && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
          trigger.focus({ preventScroll: true });
        }
      },
      { signal, capture: true },
    );
    window.addEventListener(
      'resize',
      () => {
        close();
        schedule();
      },
      { signal },
    );
    window.addEventListener('scroll', close, { signal, passive: true });
    sync();
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onDispose(() => {
      observer.disconnect();
      close();
      nav.remove();
    });
  },
});
