import { postId } from '../bilibili-enhancements/links';
import { assetUrl } from '../bilibili-player/media';

export interface Picture {
  url: URL;
  preview: string;
  extension: string;
}

function picture(value: unknown): Picture | undefined {
  const url = assetUrl(value);
  if (!url || !/(^|\.)hdslb\.com$/i.test(url.hostname)) return;
  const original = url.pathname.split('@')[0];
  const extension = original?.match(
    /^\/bfs\/(?:album|new_dyn|article|dynamic|draw)\/(?:[\w-]+\/)*[\w-]+\.(png|jpe?g|webp|gif|avif)$/i,
  )?.[1];
  if (!extension || !original) return;
  const preview = url.href;
  url.pathname = original;
  url.hash = '';
  return { url, preview, extension: extension.toLowerCase() };
}

export function unique(pictures: readonly Picture[]) {
  const seen = new Set<string>();
  return pictures.filter(({ url }) => {
    if (seen.has(url.pathname)) return false;
    seen.add(url.pathname);
    return true;
  });
}

export function attachedImages(scope: HTMLElement) {
  const entries: Picture[] = [];
  for (const element of scope.querySelectorAll<HTMLElement>('img,source[srcset],[style*="/bfs/"]')) {
    if (
      element.closest(
        'bili-comments,.reply-item,.comment-container,.bili-dyn-item__interaction,.bili-dyn-item__footer,.recommend-list,.article-recommend',
      )
    )
      continue;
    const css = element.style.backgroundImage.match(/^url\(["']?([^"')]+)["']?\)$/)?.[1];
    const values = [
      element.dataset.src,
      element.dataset.original,
      element.dataset.lazySrc,
      element.getAttribute('src'),
      element.getAttribute('srcset')?.split(/[,\s]/)[0],
      css,
    ];
    for (const value of values) {
      const item = picture(value);
      if (item) {
        entries.push(item);
        break;
      }
    }
  }
  return unique(entries);
}

export function postKey(scope: HTMLElement) {
  const url = new URL(location.href);
  const article = url.pathname.match(/^\/read\/(cv\d{1,20})(?:\/|$)/)?.[1];
  const detail = url.pathname.match(/^\/opus\/(\d{1,22})(?:\/|$)/)?.[1];
  const dynamic = url.hostname === 't.bilibili.com' ? url.pathname.match(/^\/(\d{1,22})\/?$/)?.[1] : undefined;
  return (
    article ?? detail ?? dynamic ?? postId(scope) ?? postId(scope.querySelector<HTMLElement>('.bili-dyn-item') ?? scope)
  );
}

interface Feed {
  orig?: Feed;
  modules?: {
    module_dynamic?: {
      major?: {
        opus?: { pics?: { url?: unknown }[] };
        draw?: { items?: { src?: unknown }[] };
      };
    };
  };
}

export async function publicAlbum(id: string, signal: AbortSignal) {
  if (!/^[1-9]\d{0,21}$/.test(id)) return [];
  const reply = await fetch('https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=' + id, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (!reply.ok) throw new Error('Post detail unavailable.');
  const data = (await reply.json()) as { code?: number; data?: { item?: Feed } };
  if (data.code !== 0) return [];
  const root = data.data?.item;
  const items: Picture[] = [];
  for (const item of [root, root?.orig]) {
    const major = item?.modules?.module_dynamic?.major;
    const urls = major?.opus?.pics?.map((pic) => pic.url) ?? major?.draw?.items?.map((pic) => pic.src) ?? [];
    for (const value of urls) {
      const image = picture(value);
      if (image) items.push(image);
    }
  }
  return unique(items);
}

export function filename(base: string, image: Picture, index: number) {
  return base + '-' + String(index + 1).padStart(3, '0') + '.' + image.extension;
}

export async function readImage(image: Picture, signal: AbortSignal) {
  const response = await fetch(image.url, {
    credentials: 'omit',
    redirect: 'error',
    cache: 'force-cache',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!response.ok || !/^image\/(?:jpe?g|png|gif|webp|avif)(?:;|$)/i.test(response.headers.get('content-type') ?? ''))
    throw new Error('Original image unavailable.');
  const blob = await response.blob();
  if (!blob.size) throw new Error('Empty image.');
  return blob;
}
