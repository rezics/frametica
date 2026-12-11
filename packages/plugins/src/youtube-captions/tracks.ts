import type { CaptionCue } from '@frametica/contracts';

declare const unsafeWindow: Window | undefined;

interface YouTubePlayer extends HTMLElement {
  getOption?(module: string, key: string): unknown;
  getPlayerResponse?(): PlayerData | undefined;
}

function nativePlayer() {
  const page = typeof unsafeWindow === 'undefined' ? document : unsafeWindow.document;
  return page.getElementById('movie_player') as YouTubePlayer | null;
}

export interface YouTubeCaptionTrack {
  id: string;
  label: string;
  language: string;
  vssId?: string;
  url: URL;
}

interface PlayerData {
  videoDetails?: { videoId?: string };
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: unknown[] } };
}

function embeddedPlayerData(source: string): PlayerData | undefined {
  const assignment = /(?:\bytInitialPlayerResponse|\["ytInitialPlayerResponse"\])\s*=\s*\{/.exec(source);
  if (!assignment) return undefined;
  const start = assignment.index + assignment[0].length - 1;
  let depth = 0;
  let quoted = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quoted && char === '\\') {
      index += 1;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === '{') depth += 1;
    if (char === '}' && --depth === 0) {
      try {
        return JSON.parse(source.slice(start, index + 1)) as PlayerData;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function record(value: unknown) {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function tracksFrom(data: PlayerData | undefined, mediaId: string): YouTubeCaptionTrack[] | undefined {
  if (data?.videoDetails?.videoId !== mediaId) return undefined;
  const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(tracks)) return [];
  return tracks.flatMap((value, index) => {
    const item = record(value);
    const language = text(item.languageCode);
    const address = text(item.baseUrl);
    if (!address || !language) return [];
    let url: URL;
    try {
      url = new URL(address, location.origin);
    } catch {
      return [];
    }
    if (url.origin !== location.origin || url.pathname !== '/api/timedtext') return [];
    const name = record(item.name);
    const label =
      text(name.simpleText) ||
      (Array.isArray(name.runs) ? name.runs.map((run) => text(record(run).text)).join('') : '') ||
      language;
    return [{ id: `track-${index}`, label, language, vssId: text(item.vssId) || undefined, url }];
  });
}

export function currentTrack(tracks: readonly YouTubeCaptionTrack[]) {
  try {
    const track = record(nativePlayer()?.getOption?.('captions', 'track'));
    const translation = text(record(track.translationLanguage).languageCode);
    if (translation) return tracks.find((item) => item.language === translation);
    const vss = text(track.vssId || track.id);
    const language = text(track.languageCode);
    return tracks.find((item) => vss && item.vssId === vss) ?? tracks.find((item) => item.language === language);
  } catch {
    return undefined;
  }
}

export async function loadTracks(mediaId: string, signal: AbortSignal) {
  let playerData: PlayerData | undefined;
  try {
    playerData = nativePlayer()?.getPlayerResponse?.();
  } catch {
    /* A replacing player may not be ready. */
  }
  const active = tracksFrom(playerData, mediaId);
  if (active?.length) return active;
  for (const script of document.scripts) {
    const source = script.textContent;
    if (!source?.includes('ytInitialPlayerResponse')) continue;
    const tracks = tracksFrom(embeddedPlayerData(source), mediaId);
    if (tracks?.length) return tracks;
  }
  const watch = new URL('/watch', location.origin);
  watch.searchParams.set('v', mediaId);
  const response = await fetch(watch, { signal });
  if (!response.ok) return [];
  return tracksFrom(embeddedPlayerData(await response.text()), mediaId) ?? [];
}

export async function readTrack(track: YouTubeCaptionTrack, signal: AbortSignal): Promise<CaptionCue[]> {
  const url = new URL(track.url);
  url.searchParams.set('fmt', 'json3');
  const response = await fetch(url, { signal });
  const raw = response.ok ? await response.text() : '';
  if (!raw.trim()) throw new Error('YouTube did not return this language. The native transcript is still available.');
  let data: Record<string, unknown>;
  try {
    data = record(JSON.parse(raw));
  } catch (cause) {
    throw new Error('YouTube did not return a readable subtitle track.', { cause });
  }
  const events: unknown[] = Array.isArray(data.events) ? data.events : [];
  const cues = events.flatMap((item) => {
    const event = record(item);
    if (typeof event.tStartMs !== 'number' || !Number.isSafeInteger(event.tStartMs) || !Array.isArray(event.segs))
      return [];
    const content = event.segs
      .map((segment) => text(record(segment).utf8))
      .join('')
      .trim();
    if (!content) return [];
    const endMs =
      typeof event.dDurationMs === 'number' && Number.isSafeInteger(event.dDurationMs)
        ? event.tStartMs + event.dDurationMs
        : undefined;
    return [{ text: content, startMs: event.tStartMs, endMs }];
  });
  if (!cues.length) throw new Error('This subtitle track has no available text.');
  return cues;
}
