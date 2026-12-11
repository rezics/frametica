import type { Player } from '@frametica/contracts';
import { assetUrl, currentRoute, localMedia, pageWindow } from '../bilibili-player/media';
import { videoElement } from './feature';

interface Source {
  id?: number;
  baseUrl?: string;
  base_url?: string;
  url?: string;
  codecs?: string;
  height?: number;
  bandwidth?: number;
  drm?: unknown;
  content_protection?: unknown;
}

interface PlayInfo {
  cid?: number | string;
  quality?: number;
  is_drm?: boolean;
  is_preview?: boolean;
  drm_tech_type?: number;
  dash?: { video?: Source[]; audio?: Source[] };
  durl?: Source[];
}

export interface MediaFile {
  label: string;
  type: 'video' | 'audio' | 'file';
  url: URL;
  filename: string;
}

// Only list ordinary files already offered to the current player. No additional playback request.
export function mediaFiles(player: Player, zh: boolean): MediaFile[] {
  const route = currentRoute();
  if (!route || route.mediaId !== player.mediaId || route.live || route.episode) return [];
  const video = videoElement(player);
  const { cid } = localMedia(route);
  const info = (pageWindow() as { __playinfo__?: { data?: PlayInfo } }).__playinfo__?.data;
  const files: MediaFile[] = [];
  if (video?.mediaKeys || info?.is_drm || info?.is_preview || info?.drm_tech_type) return files;
  const append = (item: Source, type: MediaFile['type'], part?: number, direct = false) => {
    if (!item || item.drm || item.content_protection) return;
    const url = assetUrl(item.baseUrl ?? item.base_url ?? item.url);
    if (!url || !/(^|\.)bilivideo\.(com|cn)$/i.test(url.hostname) || files.some((file) => file.url.href === url.href))
      return;
    // SPA navigation can leave the previous part's manifest in __playinfo__.
    if (
      !direct &&
      (!cid || !url.pathname.split('/').some((segment) => segment === cid || segment.startsWith(cid + '-')))
    )
      return;
    const extension = url.pathname.match(/\.(mp4|m4a|flv|mp3|webm|m4s)$/i)?.[1]?.toLowerCase();
    if (!extension) return;
    const ext = extension === 'm4s' ? (type === 'audio' ? 'm4a' : type === 'video' ? 'mp4' : 'm4s') : extension;
    const codec = typeof item.codecs === 'string' ? item.codecs.split('.')[0]?.toUpperCase() : undefined;
    const resolution = item.height
      ? item.height + 'p'
      : item.bandwidth
        ? Math.round(item.bandwidth / 1000) + ' kbps'
        : '';
    const label = [part ? (zh ? '片段 ' : 'Part ') + part : '', resolution, codec, ext.toUpperCase()]
      .filter(Boolean)
      .join(' · ');
    files.push({ type, label, url, filename: player.mediaId + '-' + type + '-' + (files.length + 1) + '.' + ext });
  };
  if (info && (!info.cid || String(info.cid) === cid)) {
    if (Array.isArray(info.durl)) info.durl.forEach((item, i) => append(item, 'file', i + 1));
    if (Array.isArray(info.dash?.video))
      for (const item of info.dash.video) {
        if (item?.id !== undefined && item.id === info.quality) append(item, 'video');
      }
    if (Array.isArray(info.dash?.audio)) for (const item of info.dash.audio) append(item, 'audio');
  }
  if (!files.length && video) append({ url: video.currentSrc || video.src }, 'file', undefined, true);
  return files;
}
