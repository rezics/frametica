import { onNextFrame } from '../shared/dom';
import { choice, enhancement, feeds, live, main, toggle } from './feature';

const searchInput =
  '.bili-header #nav-searchform input.nav-search-input, .center-search-container input.nav-search-input, #nav-searchform input.nav-search-content';
const site = 'https://www.bilibili.com';
const targets: Record<string, [string, string, string]> = {
  av: [site + '/video/av', 'Video', '视频'],
  uid: ['https://space.bilibili.com/', 'Profile', '个人空间'],
  ep: [site + '/bangumi/play/ep', 'Episode', '剧集'],
  ss: [site + '/bangumi/play/ss', 'Season', '番剧'],
  md: [site + '/bangumi/media/md', 'Media', '影视详情'],
  cv: [site + '/read/cv', 'Article', '专栏'],
  au: [site + '/audio/au', 'Audio', '音频'],
  am: [site + '/audio/am', 'Playlist', '音频歌单'],
  live: ['https://live.bilibili.com/', 'Live room', '直播间'],
};

function destination(value: string, zh: boolean) {
  const text = value.trim();
  // The two-letter prefix is case-insensitive. The encoded video ID is not.
  if (/^[Bb][Vv]1[1-9a-km-zA-HJ-NP-Z]{9}$/.test(text)) {
    return { href: site + '/video/BV' + text.slice(2), label: zh ? '视频' : 'Video' };
  }
  const [, kind, num] = text.match(/^(av|uid|ep|ss|md|cv|au|am|live)\s*[:：]?\s*([1-9]\d{0,18})$/i) ?? [];
  if (!kind || !num) return;
  const entry = targets[kind.toLowerCase()];
  if (!entry) return;
  return { href: entry[0] + num, label: zh ? entry[2] : entry[1] };
}

function hasSelection(input: HTMLInputElement) {
  if (input.getAttribute('aria-activedescendant')) return true;
  return !!input
    .closest('.center-search-container, .nav-search')
    ?.querySelector(
      '.search-panel [aria-selected="true"], .search-panel .suggestions .active, .search-panel .suggest-item.focus',
    );
}

export const directSearch = enhancement({
  id: 'bilibili-direct-search',
  icon: 'search',
  group: 'tools',
  permissions: ['page.read', 'page.modify'],
  hosts: [main, ...feeds, live],
  localized: true,
  label: 'Jump to a Bilibili ID',
  description: 'Type a BV, av, UID, ep, ss, md, cv, au, am or live ID in the header. Alt + Enter opens it directly.',
  zh: {
    label: '搜索框直达',
    description: '在顶栏输入 BV、av、UID、ep、ss、md、cv、au、am 或 live 编号，默认按 Alt + Enter 直达。',
  },
  settings: {
    action: choice('Shortcut for an exact match', '完整编号的直达方式', [
      ['alt', 'Alt + Enter', 'Alt + Enter'],
      ['enter', 'Enter (unless selecting a suggestion)', 'Enter（选择搜索建议时除外）'],
      ['hint', 'Link only', '只显示链接'],
    ]),
    newTab: toggle('Open in a new tab', '在新标签页打开', true),
  },
  activate(ctx, o, zh) {
    const signal = ctx.signal;
    const hint = document.createElement('a');
    hint.dataset.frameticaDirectSearch = '';
    hint.style.cssText =
      'position:fixed;z-index:2147482750;border-radius:5px;background:var(--bg1_float,#fff);color:var(--brand_blue,#00aeec);font:500 12px/20px system-ui,sans-serif;padding:0 6px;white-space:nowrap;cursor:pointer;text-decoration:none';
    if (o.newTab) {
      hint.target = '_blank';
      hint.rel = 'noopener noreferrer';
    }
    const shortcut = o.action === 'alt' ? 'Alt + ↵' : o.action === 'enter' ? '↵' : '';
    const open = zh ? '直达' : 'Open';
    hint.addEventListener('pointerdown', (event) => event.preventDefault());
    let current: HTMLInputElement | undefined;
    let composing: HTMLInputElement | undefined;
    function close() {
      current = undefined;
      hint.remove();
    }
    function show(input: HTMLInputElement) {
      const match = destination(input.value, zh);
      if (!input.isConnected || !match || composing === input || document.activeElement !== input) {
        close();
        return;
      }
      current = input;
      const rect = input.getBoundingClientRect();
      hint.href = match.href;
      hint.title = [open, match.label, input.value.trim(), shortcut].filter(Boolean).join(' ');
      hint.setAttribute('aria-label', hint.title);
      hint.textContent = rect.width > 295 && shortcut ? open + ' · ' + shortcut : rect.width < 170 ? '↗' : open;
      if (rect.width < 48 || rect.height === 0) {
        hint.remove();
        return;
      }
      if (!hint.isConnected) document.body.append(hint);
      hint.style.top = rect.top + (rect.height - hint.offsetHeight) / 2 + 'px';
      hint.style.left = rect.right - hint.offsetWidth - 4 + 'px';
    }
    const reposition = onNextFrame(() => {
      if (current) show(current);
    }, signal);
    function onInput(event: Event) {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.matches(searchInput)) show(input);
    }
    const capture = { signal, capture: true };
    document.addEventListener('focusin', onInput, capture);
    document.addEventListener('input', onInput, capture);
    document.addEventListener(
      'focusout',
      (event) => {
        if (event.target === composing) composing = undefined;
        if ((event.target === current && event.relatedTarget !== hint) || event.target === hint) close();
      },
      capture,
    );
    document.addEventListener(
      'compositionstart',
      (event) => {
        if (event.target instanceof HTMLInputElement && event.target.matches(searchInput)) {
          composing = event.target;
          close();
        }
      },
      capture,
    );
    document.addEventListener(
      'compositionend',
      (event) => {
        composing = undefined;
        onInput(event);
      },
      capture,
    );
    document.addEventListener(
      'keydown',
      (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.matches(searchInput)) return;
        if (event.key === 'Escape') {
          close();
          return;
        }
        if (
          !event.isTrusted ||
          event.defaultPrevented ||
          event.key !== 'Enter' ||
          event.repeat ||
          event.isComposing ||
          composing === input ||
          event.ctrlKey ||
          event.shiftKey ||
          event.metaKey
        )
          return;
        if (o.action === 'hint' || event.altKey !== (o.action === 'alt') || (!event.altKey && hasSelection(input)))
          return;
        const match = destination(input.value, zh);
        if (!match) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
        if (o.newTab) window.open(match.href, '_blank', 'noopener,noreferrer');
        else location.assign(match.href);
      },
      capture,
    );
    window.addEventListener('resize', reposition, { signal });
    window.addEventListener(
      'scroll',
      () => {
        if (current) reposition();
      },
      { signal, passive: true },
    );
    ctx.onDispose(close);
  },
});
