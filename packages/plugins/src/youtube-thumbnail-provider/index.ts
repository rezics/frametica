import { thumbnailProvider } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { youtubeShortId } from '../shared/youtube-page';

function isAvailable(url: URL, minimumWidth: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const image = new Image();
    function finish(available: boolean) {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      image.onload = image.onerror = null;
      if (!available) image.removeAttribute('src');
      resolve(available);
    }
    const cancel = () => finish(false);
    const timeout = window.setTimeout(cancel, 2500);
    signal.addEventListener('abort', cancel, { once: true });
    image.onload = () => finish(image.naturalWidth >= minimumWidth);
    image.onerror = cancel;
    image.src = url.href;
  });
}

export const youtubeThumbnailProvider = definePlugin({
  id: 'youtube-thumbnail-provider',
  provides: [thumbnailProvider],
  activate(ctx) {
    ctx.provide(thumbnailProvider, {
      async resolve(id, signal) {
        if (!/^[\w-]{11}$/.test(id)) return undefined;
        if (youtubeShortId() === id) {
          const portrait = new URL(`https://i.ytimg.com/vi/${id}/oardefault.jpg`);
          if (await isAvailable(portrait, 121, signal)) return portrait;
        }
        for (const [file, minimumWidth] of [
          ['maxresdefault', 641],
          ['sddefault', 481],
          ['hqdefault', 321],
          ['mqdefault', 121],
          ['default', 120],
        ] as const) {
          if (signal.aborted) return undefined;
          const url = new URL(`https://i.ytimg.com/vi/${id}/${file}.jpg`);
          if (await isAvailable(url, minimumWidth, signal)) return url;
        }
        return undefined;
      },
    });
  },
});
