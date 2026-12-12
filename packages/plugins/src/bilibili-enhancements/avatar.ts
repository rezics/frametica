import { assetUrl } from '../bilibili-player/media';
import { enhancement, feeds, live, main, numberField, toggle } from './feature';

const container =
  '.header-avatar-wrap, .h-avatar, .bili-avatar, bili-avatar, .up-avatar, .bili-avatar-img, .bili-avatar-face, .bili-dyn-avatar';

function original(image: HTMLImageElement) {
  const url = assetUrl(image.currentSrc || image.src);
  if (!url || !/(^|\.)hdslb\.com$/i.test(url.hostname)) return;
  const path = url.pathname.split('@')[0];
  if (!path || !/^\/bfs\/face\/(?:[\w-]+\/)*[\w-]+\.(?:png|webp|jpe?g|gif|avif)$/i.test(path)) return;
  url.pathname = path;
  return url.href;
}

function avatar(event: Event) {
  // Comment avatars can be nested inside several open shadow roots.
  for (const node of event.composedPath()) {
    if (!(node instanceof Element)) continue;
    if (node instanceof HTMLImageElement && original(node)) return node;
    if (!node.matches(container)) continue;
    const image = node.querySelector<HTMLImageElement>('img[src*="/bfs/face/"]');
    if (image) return image;
  }
}

export const avatarPreview = enhancement({
  id: 'bilibili-avatar',
  icon: 'user',
  hosts: [main, ...feeds, live],
  group: 'display',
  permissions: ['page.read', 'page.modify', 'network.bilibili'],
  label: 'Avatar preview',
  description: 'Hover over an avatar for a larger preview. Alt-click to open its original image.',
  zh: { label: '高清头像预览', description: '悬停预览头像，按住 Alt 点击可在新标签页打开原图。' },
  settings: {
    size: numberField('Preview width (px)', '预览宽度（像素）', 220, 120, 480, 20),
    delay: numberField('Hover delay (ms)', '悬停延迟（毫秒）', 350, 0, 1000, 50),
    open: toggle('Alt-click to open the full image', 'Alt + 点击打开头像原图'),
  },
  activate(ctx, o) {
    const signal = ctx.signal;
    const capture = { signal, capture: true };
    const preview = document.createElement('img');
    preview.dataset.frameticaAvatarPreview = '';
    preview.alt = '';
    preview.style.cssText =
      'position:fixed;pointer-events:none;z-index:2147482740;border-radius:14px;border:2px solid var(--bg1_float,#fff);box-shadow:0 10px 34px rgb(0 0 0 / .24);object-fit:contain;box-sizing:border-box;background:var(--bg1,#fff)';
    let current: HTMLImageElement | undefined;
    let timer = 0;
    const close = () => {
      if (!current) return;
      clearTimeout(timer);
      current = undefined;
      preview.remove();
      preview.removeAttribute('src');
    };
    function show(event: Event) {
      if (!event.isTrusted) return;
      const image = avatar(event);
      if (image === current) return;
      close();
      const url = image && original(image);
      if (!image || !url) return;
      current = image;
      timer = window.setTimeout(() => {
        if (!image.isConnected || original(image) !== url) return;
        const rect = image.getBoundingClientRect();
        const size = Math.min(o.size, innerWidth - 16, innerHeight - 16);
        const left = rect.right + size + 20 < innerWidth ? rect.right + 12 : rect.left - size - 12;
        preview.style.width = preview.style.height = size + 'px';
        preview.style.top = Math.max(8, Math.min(rect.top + (rect.height - size) / 2, innerHeight - size - 8)) + 'px';
        preview.style.left = Math.max(8, left) + 'px';
        preview.src = url;
        document.body.append(preview);
      }, o.delay);
    }
    preview.addEventListener('error', close);
    document.addEventListener(
      'pointerover',
      (event) => {
        if (event.pointerType !== 'touch') show(event);
      },
      capture,
    );
    document.addEventListener('pointerout', close, capture);
    document.addEventListener('focusin', show, capture);
    document.addEventListener('focusout', close, capture);
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') close();
      },
      capture,
    );
    window.addEventListener('scroll', close, { ...capture, passive: true });
    window.addEventListener('resize', close, { signal });
    if (o.open)
      document.addEventListener(
        'click',
        (event) => {
          if (
            !event.isTrusted ||
            event.button !== 0 ||
            !event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          const image = avatar(event);
          const url = image && original(image);
          if (!url) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          close();
          window.open(url, '_blank', 'noopener,noreferrer');
        },
        capture,
      );
    ctx.onDispose(close);
  },
});
