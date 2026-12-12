import { managedDownload, navigation } from '@frametica/contracts';
import { assetUrl, currentRoute } from '../bilibili-player/media';
import { enhancement, feeds, live, main, toggle } from './feature';

function clean(url: URL) {
  const tracking =
    /^(?:spm_id_from|spm_id|spm|vd_source|share_(?:source|medium|plat|session_id|tag|times)|sharefrom|share_source|shareid|timestamp|unique_k|bbid|buvid|from_spmid|from_source|broadcast_type|utm_.+)$/i;
  let changed = false;
  for (const key of [...url.searchParams.keys()]) {
    if (tracking.test(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  return changed;
}

const links = enhancement({
  id: 'bilibili-clean-links',
  icon: 'link',
  group: 'tools',
  hosts: [main, ...feeds, live],
  permissions: ['page.modify'],
  label: 'Clean Bilibili links',
  description: 'Strip tracking parameters while retaining part numbers, timestamps, searches and reply links.',
  zh: { label: '网址参数清理', description: '删除站内链接中的分享与追踪参数，保留分 P、时间戳、搜索条件和评论定位。' },
  settings: {
    address: toggle('Clean the address bar', '清理地址栏'),
    links: toggle('Clean links on click and right click', '点击或右键时清理链接'),
    sameTab: toggle('Open video recommendations in this tab', '推荐视频在当前标签页打开', false),
  },
  requires: [navigation],
  activate(ctx, options) {
    const signal = ctx.signal;
    if (options.address) {
      const update = () => {
        const url = new URL(location.href);
        if (clean(url)) history.replaceState(history.state, '', url);
      };
      update();
      ctx.onDispose(ctx.get(navigation).watch(update));
      window.addEventListener('popstate', update, { signal });
      const current = (window as Window & { navigation?: EventTarget }).navigation;
      current?.addEventListener('currententrychange', update, { signal });
    }
    if (!options.links && !options.sameTab) return;
    const intercept = (event: MouseEvent) => {
      const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement);
      if (
        !(link instanceof HTMLAnchorElement) ||
        !link.href ||
        !['https:', 'http:'].includes(link.protocol) ||
        !/(^|\.)bilibili\.com$/.test(link.hostname)
      )
        return;
      const url = new URL(link.href);
      const previous = link.getAttribute('href');
      const target = link.getAttribute('target');
      const sameTab =
        options.sameTab &&
        event.type === 'click' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        !event.altKey &&
        target === '_blank' &&
        link.closest('#reco_list, .recommend-list-v1, .rcmd-list');
      const changed = options.links && clean(url);
      if (!sameTab && !changed) return;
      if (changed) link.href = url.href;
      if (sameTab) link.target = '_self';
      window.setTimeout(() => {
        if (changed && previous !== null && link.href === url.href) link.setAttribute('href', previous);
        if (sameTab && link.target === '_self') link.target = '_blank';
      }, 0);
    };
    document.addEventListener('click', intercept, { signal, capture: true });
    document.addEventListener('auxclick', intercept, { signal, capture: true });
    document.addEventListener('contextmenu', intercept, { signal, capture: true });
  },
});

export function postId(card: HTMLElement) {
  const href = card.querySelector<HTMLAnchorElement>(
    '.bili-dyn-time a, a.bili-dyn-time, a[href*="/opus/"], a[href*="t.bilibili.com/"]',
  )?.href;
  const data = (card as HTMLElement & { __vue__?: { data?: { id_str?: unknown } } }).__vue__?.data;
  const id =
    card.dataset.did ??
    card.dataset.dynamicId ??
    data?.id_str ??
    href?.match(/(?:t\.bilibili\.com|www\.bilibili\.com\/opus)\/(\d+)/)?.[1];
  if (typeof id === 'string' && /^\d{1,22}$/.test(id)) return id;
}

export function replyLink(element: HTMLElement, id: string) {
  let item: Element | null = element;
  while (item) {
    const post = item.closest<HTMLElement>('.bili-dyn-list__item') ?? item.closest<HTMLElement>('.bili-dyn-item');
    const did = post && postId(post);
    if (did) return 'https://t.bilibili.com/' + did + '#reply' + id;
    const root = item.getRootNode();
    item = root instanceof ShadowRoot ? root.host : null;
  }
  const url = currentRoute()?.url ?? new URL(location.href);
  clean(url);
  url.hash = 'reply' + id;
  return url.href;
}

export function addCopyButton(target: Element | ShadowRoot, name: 'reply' | 'post', url: () => string, zh: boolean) {
  const marker = '[data-frametica-copy="' + name + '"]';
  if (target.querySelector(marker)) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.frameticaCopy = name;
  const label = zh ? '复制链接' : 'Copy link';
  button.textContent = label;
  button.style.cssText =
    'cursor:pointer;color:var(--text2,#667185);font:inherit;font-size:12px;border:0;background:transparent;padding:3px 8px';
  let timer = 0;
  button.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(url());
      button.textContent = zh ? '已复制' : 'Copied';
    } catch {
      button.textContent = zh ? '复制失败' : 'Copy failed';
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      button.textContent = label;
    }, 1800);
  });
  target.append(button);
}

const originals = enhancement({
  id: 'bilibili-original-images',
  icon: 'image',
  hosts: [main, ...feeds],
  group: 'tools',
  label: 'Original images',
  description: 'Alt-click an image in a post or comment to download its original file from Bilibili.',
  zh: { label: '保存动态与评论原图', description: '按住 Alt 点击动态或评论中的图片，下载 B 站提供的未缩放图片。' },
  permissions: ['page.read', 'downloads'],
  localized: true,
  requires: [managedDownload],
  activate(ctx, _o, zh) {
    const download = ctx.get(managedDownload);
    const message = document.createElement('div');
    message.setAttribute('role', 'status');
    message.style.cssText =
      'position:fixed;z-index:2147483000;bottom:32px;left:50%;transform:translateX(-50%);padding:10px 14px;background:#15181e;color:white;border-radius:8px;font:14px system-ui';
    let timer = 0;
    ctx.onDispose(() => {
      clearTimeout(timer);
      message.remove();
    });
    document.addEventListener(
      'click',
      (event) => {
        if (!event.isTrusted || !event.altKey || event.ctrlKey || event.metaKey || event.button !== 0) return;
        const path = event.composedPath();
        if (
          !path.some(
            (node) =>
              node instanceof Element &&
              node.matches(
                '.bili-dyn-item, .bili-dyn-list__item, .bili-opus-view, .opus-detail, .reply-item, .sub-reply-item, bili-comments',
              ),
          )
        )
          return;
        const image = path.find((node) => node instanceof HTMLImageElement);
        if (!(image instanceof HTMLImageElement)) return;
        const url = assetUrl(image.currentSrc || image.src);
        if (!url || !/(^|\.)hdslb\.com$/i.test(url.hostname)) return;
        const original = url.pathname.split('@')[0];
        const file = original?.match(
          /^\/bfs\/(?:album|new_dyn|article|garb|dynamic|reply)\/(?:[\w-]+\/)*([\w-]+\.(?:png|webp|jpg|jpeg|gif|avif))$/i,
        )?.[1];
        if (!file || !original) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        url.pathname = original;
        void download(url, file).then((ok) => {
          if (ctx.signal.aborted) return;
          message.textContent = ok ? (zh ? '原图已保存' : 'Image saved') : zh ? '无法保存原图' : 'Could not save image';
          document.body.append(message);
          clearTimeout(timer);
          timer = window.setTimeout(() => message.remove(), 2500);
        });
      },
      { signal: ctx.signal, capture: true },
    );
  },
});
export const linkFeatures = [links, originals];
