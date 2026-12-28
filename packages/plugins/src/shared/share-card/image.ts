export interface ShareCardDetails {
  title: string;
  channel: string;
  banner?(this: void, signal: AbortSignal): Promise<string | undefined>;
  date?: string;
  avatar?: string;
  duration?: string;
  live: boolean;
  views?: string;
  likes?: string;
  portrait?: boolean;
  link: string;
}

export interface ShareCardBrand {
  name: string;
  accent: string;
}

function loadImage(url: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    signal.throwIfAborted();
    const image = new Image();
    image.crossOrigin = 'anonymous';

    function finish() {
      clearTimeout(timeout);
      signal.removeEventListener('abort', fail);
      image.onload = image.onerror = null;
    }
    function fail() {
      finish();
      image.removeAttribute('src');
      reject(new Error('Could not load a share card image.'));
    }

    const timeout = window.setTimeout(fail, 6000);
    signal.addEventListener('abort', fail, { once: true });
    image.onerror = fail;
    image.onload = () => {
      finish();
      resolve(image);
    };
    image.src = url;
  });
}

async function loadBanner(banner: NonNullable<ShareCardDetails['banner']>, signal: AbortSignal) {
  if (signal.aborted) return undefined;
  const request = new AbortController();
  const cancel = () => request.abort();
  const timeout = window.setTimeout(cancel, 5500);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const url = await banner(request.signal);
    return url ? await loadImage(url, request.signal) : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const width = w / scale;
  const height = h / scale;
  ctx.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2, width, height, x, y, w, h);
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

const font = 'system-ui, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
const graphemes = new Intl.Segmenter();
const words = new Intl.Segmenter(undefined, { granularity: 'word' });

function fit(ctx: CanvasRenderingContext2D, text: string, width: number, suffix = '…') {
  if (ctx.measureText(text).width <= width) return text;
  let line = '';
  for (const { segment } of graphemes.segment(text)) {
    if (ctx.measureText(line + segment + suffix).width > width) break;
    line += segment;
  }
  return line.trimEnd() + suffix;
}

function titleLines(ctx: CanvasRenderingContext2D, title: string, width: number) {
  const text = title.replace(/\s+/g, ' ').trim();
  let first = '';
  for (const { segment } of words.segment(text)) {
    if (ctx.measureText(first + segment).width > width) break;
    first += segment;
  }
  first ||= fit(ctx, text, width, '');
  const second = text.slice(first.length).trim();
  return [first.trimEnd(), fit(ctx, second, width)];
}

function drawCard(
  cover: HTMLImageElement,
  avatar: HTMLImageElement | undefined,
  banner: HTMLImageElement | undefined,
  details: ShareCardDetails,
  brand: ShareCardBrand,
) {
  const portrait = details.portrait && cover.naturalHeight > cover.naturalWidth;
  const coverWidth = portrait ? 720 : 1104;
  const coverHeight = portrait
    ? Math.min(1280, Math.round((coverWidth * cover.naturalHeight) / cover.naturalWidth))
    : 621;
  const coverBottom = 172 + coverHeight;
  const canvas = document.createElement('canvas');
  canvas.width = coverWidth + 96;
  canvas.height = coverBottom + 159 + 48;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering is unavailable.');

  ctx.fillStyle = '#242028';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.filter = 'blur(42px)';
  drawCover(ctx, cover, -48, -48, width + 96, height + 96);
  ctx.restore();
  ctx.fillStyle = 'rgba(20, 15, 24, 0.68)';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  rounded(ctx, 23, 23, width - 46, height - 46, 30);
  ctx.clip();
  ctx.fillStyle = '#2e2330';
  ctx.fillRect(23, 23, width - 46, 132);
  if (banner) {
    drawCover(ctx, banner, 23, 23, width - 46, 132);
    const tint = ctx.createLinearGradient(23, 0, width - 23, 0);
    tint.addColorStop(0, 'rgba(20, 12, 20, 0.66)');
    tint.addColorStop(0.61, 'rgba(20, 12, 20, 0.35)');
    tint.addColorStop(1, 'rgba(20, 12, 20, 0.6)');
    ctx.fillStyle = tint;
    ctx.fillRect(23, 23, width - 46, 132);
  }
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  rounded(ctx, 23, 23, width - 46, height - 46, 30);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(102, 99, 44, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    drawCover(ctx, avatar, 58, 55, 88, 88);
  } else {
    ctx.fillStyle = '#513137';
    ctx.fillRect(58, 55, 88, 88);
    ctx.fillStyle = '#fff5f2';
    ctx.font = `700 34px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(graphemes.segment(details.channel).containing(0)?.segment || '▶', 102, 99);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.arc(102, 99, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `700 34px ${font}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(fit(ctx, details.channel, width - 450), 170, details.date ? 84 : 99);
  if (details.date) {
    ctx.font = `500 23px ${font}`;
    ctx.fillStyle = '#f4e9ee';
    ctx.fillText(fit(ctx, details.date, width - 450), 170, 121);
  }

  ctx.fillStyle = brand.accent;
  const logoX = width - 241;
  rounded(ctx, logoX, 79, 59, 40, 11);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(logoX + 24, 89);
  ctx.lineTo(logoX + 24, 109);
  ctx.lineTo(logoX + 41, 99);
  ctx.closePath();
  ctx.fill();
  ctx.font = `750 29px ${font}`;
  ctx.fillText(brand.name, logoX + 71, 100);

  ctx.save();
  rounded(ctx, 48, 172, coverWidth, coverHeight + 159, 23);
  ctx.clip();
  drawCover(ctx, cover, 48, 172, coverWidth, coverHeight);
  const shade = ctx.createLinearGradient(0, coverBottom - 125, 0, coverBottom);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.86)');
  ctx.fillStyle = shade;
  ctx.fillRect(48, coverBottom - 125, coverWidth, 125);

  const chinese = /^zh\b/i.test(document.documentElement.lang);
  const stats = [
    details.views && `${details.views} ${chinese ? '播放' : 'views'}`,
    details.likes && `${details.likes} ${chinese ? '点赞' : 'likes'}`,
  ];
  ctx.fillStyle = '#fff';
  ctx.font = `600 24px ${font}`;
  const badge = details.live ? (chinese ? '直播' : 'LIVE') : details.duration;
  const badgeWidth = badge ? ctx.measureText(badge).width + 32 : 0;
  ctx.fillText(fit(ctx, stats.filter(Boolean).join('   ·   '), coverWidth - 80 - badgeWidth), 78, coverBottom - 37);
  if (badge) {
    ctx.fillStyle = details.live ? '#c6002e' : 'rgba(0, 0, 0, 0.75)';
    rounded(ctx, width - 78 - badgeWidth, coverBottom - 58, badgeWidth, 42, 9);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.fillText(badge, width - 94, coverBottom - 37);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = '#fff8f3';
  ctx.fillRect(48, coverBottom, coverWidth, 159);
  ctx.fillStyle = '#201922';
  ctx.font = `700 36px ${font}`;
  const [first, second] = titleLines(ctx, details.title, coverWidth - 60);
  ctx.fillText(first ?? '', 78, coverBottom + (second ? 37 : 57));
  if (second) ctx.fillText(second, 78, coverBottom + 80);
  ctx.fillStyle = '#654f60';
  ctx.font = `500 22px ${font}`;
  ctx.fillText(details.link, 78, coverBottom + 130);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.74)';
  rounded(ctx, 48, 172, coverWidth, coverHeight + 159, 23);
  ctx.stroke();
  return canvas;
}

export async function renderShareCard(
  coverUrl: URL,
  details: ShareCardDetails,
  brand: ShareCardBrand,
  signal: AbortSignal,
) {
  const [cover, avatar, banner] = await Promise.all([
    loadImage(coverUrl.href, signal),
    details.avatar ? loadImage(details.avatar, signal).catch(() => undefined) : undefined,
    details.banner ? loadBanner(details.banner, signal) : undefined,
  ]);
  signal.throwIfAborted();
  const canvas = drawCard(cover, avatar, banner, details, brand);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the share card.'))),
      'image/png',
    );
  });
}
