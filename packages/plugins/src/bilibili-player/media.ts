import type { Player } from '@frametica/contracts';

interface PageVideo {
  aid?: unknown;
  bvid?: unknown;
  cid?: unknown;
  pic?: unknown;
  title?: unknown;
  owner?: { name?: unknown; face?: unknown };
  pages?: { page?: unknown; part?: unknown; cid?: unknown }[];
  stat?: { view?: unknown; like?: unknown };
}

interface Episode {
  id?: unknown;
  ep_id?: unknown;
  aid?: unknown;
  bvid?: unknown;
  cid?: unknown;
  cover?: unknown;
  long_title?: unknown;
  longTitle?: unknown;
  title?: unknown;
}

interface Page {
  aid?: unknown;
  bvid?: unknown;
  cid?: unknown;
  player?: { setPlaybackRate?(rate: number): void };
  __INITIAL_STATE__?: {
    videoData?: PageVideo;
    epInfo?: Episode;
    epList?: Episode[];
    mediaInfo?: { title?: unknown };
  };
}

declare const unsafeWindow: Page | undefined;
export const pageWindow = (): Page => (typeof unsafeWindow === 'undefined' ? (window as Page) : unsafeWindow);

function digits(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value) ? value : undefined;
}

function bv(value: unknown) {
  return typeof value === 'string' && /^BV[a-zA-Z0-9]{1,32}$/.test(value) ? value : undefined;
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString() : undefined;
}

export interface MediaRoute {
  mediaId: string;
  part: number;
  url: URL;
  bvid?: string;
  aid?: string;
  episode?: string;
  live?: boolean;
}

// The same element survives many Bilibili route changes. Keep the part number in its stable media key.
export function currentRoute(): MediaRoute | undefined {
  const { hostname, pathname, searchParams } = new URL(location.href);
  if (hostname === 'live.bilibili.com') {
    const room = /^\/(?:blanc\/)?(\d+)(?:\/|$)/.exec(pathname)?.[1];
    return room
      ? { mediaId: 'live-' + room, part: 1, live: true, url: new URL('https://live.bilibili.com/' + room) }
      : undefined;
  }
  if (hostname !== 'www.bilibili.com') return;
  const episode = /^\/bangumi\/play\/(ep\d+|ss\d+)(?:\/|$)/.exec(pathname)?.[1];
  if (episode) {
    const id = episode.startsWith('ss') ? digits(pageWindow().__INITIAL_STATE__?.epInfo?.id) : undefined;
    const mediaId = id ? 'ep' + id : episode;
    return { mediaId, part: 1, episode: mediaId, url: new URL('https://www.bilibili.com/bangumi/play/' + mediaId) };
  }

  const videoId = /^\/video\/([^/]+)/.exec(pathname)?.[1];
  const collection = /^\/(?:list|medialist\/play|festival)\//.test(pathname);
  if (!videoId && !collection) return;
  const page = pageWindow();
  const bvid = videoId ? bv(videoId) : (bv(searchParams.get('bvid')) ?? bv(page.bvid));
  const aid = videoId ? digits(/^av(\d+)$/.exec(videoId)?.[1]) : (digits(searchParams.get('aid')) ?? digits(page.aid));
  if (!bvid && !aid) return;
  const id = bvid ?? 'av' + aid;
  const part = Number(digits(searchParams.get('p')) ?? 1);
  const url = new URL('https://www.bilibili.com/video/' + id + '/');
  if (part > 1) url.searchParams.set('p', String(part));
  return { mediaId: id + '-p' + part, part, bvid, aid, url };
}

export function timedLink(route: MediaRoute, seconds: number) {
  const url = new URL(route.url);
  if (!route.live && Number.isFinite(seconds)) url.searchParams.set('t', String(Math.max(0, Math.floor(seconds))));
  return url;
}

// Only allow public Bilibili asset hosts. Never follow a URL from page state with user credentials.
export function assetUrl(value: unknown) {
  if (typeof value !== 'string' || !/^(?:https?:)?\/\//i.test(value)) return;
  try {
    const url = new URL(value, location.origin);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
    if (/(^|\.)(hdslb\.com|bilibili\.com|bilivideo\.(?:com|cn))$/i.test(url.hostname)) return url;
  } catch {
    // Some partial navigation states advertise a cover before they have a URL.
  }
}

export interface BilibiliMedia {
  aid?: string;
  bvid?: string;
  cid?: string;
  title?: string;
  partTitle?: string;
  cover?: URL;
  owner?: string;
  avatar?: URL;
  views?: string;
  likes?: string;
}

function videoInfo(route: MediaRoute, video: PageVideo): BilibiliMedia {
  const part = Array.isArray(video.pages) ? video.pages.find((p) => Number(p?.page) === route.part) : undefined;
  return {
    aid: digits(video.aid) ?? route.aid,
    bvid: bv(video.bvid) ?? route.bvid,
    cid: digits(part?.cid) ?? (route.part === 1 ? digits(video.cid) : undefined),
    title: text(video.title),
    partTitle: video.pages && video.pages.length > 1 ? text(part?.part) : undefined,
    cover: assetUrl(video.pic),
    owner: text(video.owner?.name),
    avatar: assetUrl(video.owner?.face),
    views: count(video.stat?.view),
    likes: count(video.stat?.like),
  };
}

function episodeInfo(episode: Episode, title: unknown): BilibiliMedia {
  return {
    aid: digits(episode.aid),
    bvid: bv(episode.bvid),
    cid: digits(episode.cid),
    title: text(title),
    partTitle: text(episode.long_title) ?? text(episode.longTitle) ?? text(episode.title),
    cover: assetUrl(episode.cover),
  };
}

function episodeMatches(route: MediaRoute, episode?: Episode) {
  return 'ep' + (digits(episode?.id) ?? digits(episode?.ep_id)) === route.episode;
}

function videoMatches(route: MediaRoute, video?: PageVideo) {
  return Boolean((route.bvid && bv(video?.bvid) === route.bvid) || (route.aid && digits(video?.aid) === route.aid));
}

let resolved: { mediaId: string; data: BilibiliMedia } | undefined;

export function localMedia(route: MediaRoute): BilibiliMedia {
  if (resolved?.mediaId === route.mediaId) return resolved.data;
  const page = pageWindow();
  const initial = page.__INITIAL_STATE__;
  if (route.episode) {
    const episode = episodeMatches(route, initial?.epInfo)
      ? initial?.epInfo
      : Array.isArray(initial?.epList)
        ? initial.epList.find((ep) => episodeMatches(route, ep))
        : undefined;
    if (episode) return episodeInfo(episode, initial?.mediaInfo?.title);
  }
  if (initial?.videoData && videoMatches(route, initial.videoData)) return videoInfo(route, initial.videoData);
  const data: BilibiliMedia = { aid: route.aid, bvid: route.bvid };
  if (videoMatches(route, page)) {
    data.aid ??= digits(page.aid);
    data.bvid ??= bv(page.bvid);
    if (route.part === 1) data.cid = digits(page.cid);
  }
  const canonical = assetUrl(document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content);
  if (route.live || canonical?.pathname.replace(/\/$/, '') === route.url.pathname.replace(/\/$/, '')) {
    data.cover = assetUrl(document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content);
    data.title = text(document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content);
  }
  return data;
}

export async function getJson<T>(url: URL, signal: AbortSignal, kind: 'api' | 'asset' = 'api'): Promise<T> {
  signal.throwIfAborted();
  const request = new AbortController();
  const abort = () => request.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 10000);
  try {
    const response = await fetch(url, {
      signal: request.signal,
      credentials: kind === 'api' && url.origin === 'https://api.bilibili.com' ? 'include' : 'omit',
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Bilibili request failed.');
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

async function fetchMedia(route: MediaRoute, signal: AbortSignal) {
  if (route.live) return;
  if (route.episode) {
    if (!route.episode.startsWith('ep')) return;
    const url = new URL('https://api.bilibili.com/pgc/view/web/season');
    url.searchParams.set('ep_id', route.episode.slice(2));
    const { code, result } = await getJson<{ code: number; result?: { episodes?: Episode[]; season_title?: string } }>(
      url,
      signal,
    );
    if (code || !Array.isArray(result?.episodes)) return;
    const episode = result.episodes.find((ep) => episodeMatches(route, ep));
    if (episode) return episodeInfo(episode, result.season_title);
    return;
  }
  const url = new URL('https://api.bilibili.com/x/web-interface/view');
  if (route.bvid) url.searchParams.set('bvid', route.bvid);
  else if (route.aid) url.searchParams.set('aid', route.aid);
  else return;
  const { code, data } = await getJson<{ code: number; data?: PageVideo }>(url, signal);
  if (code || !data || !videoMatches(route, data)) return;
  return videoInfo(route, data);
}

// Use page data first. API results belong to the part that requested them, even after an SPA transition.
export async function resolveMedia(
  player: Pick<Player, 'mediaId'>,
  signal: AbortSignal,
  field: 'cid' | 'cover' = 'cid',
): Promise<BilibiliMedia> {
  signal.throwIfAborted();
  const route = currentRoute();
  if (!route || route.mediaId !== player.mediaId) throw new Error('The active video changed.');
  const local = localMedia(route);
  if (local[field] || route.live) return local;
  const remote = await fetchMedia(route, signal);
  signal.throwIfAborted();
  if (currentRoute()?.mediaId !== route.mediaId) throw new Error('The active video changed.');
  if (!remote) return local;
  resolved = { mediaId: route.mediaId, data: remote };
  return remote;
}
