declare const unsafeWindow: (Window & typeof globalThis) | undefined;

interface YouTubePlayer extends HTMLElement {
  getOption?(module: string, key: string): unknown;
  setOption?(module: string, key: string, value: unknown): void;
  loadModule?(module: string): void;
  getPlayerResponse?(): PlayerData | undefined;
}

export function playbackWindow() {
  return typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
}

function nativePlayer() {
  return playbackWindow().document.getElementById('movie_player') as YouTubePlayer | null;
}

export interface YouTubeCaptionTrack {
  id: string;
  label: string;
  language: string;
  vssId?: string;
  kind: string;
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
    const kind = text(item.kind) || url.searchParams.get('kind') || '';
    return [{ id: `track-${index}`, label, language, vssId: text(item.vssId) || undefined, kind }];
  });
}

export function currentTrack(tracks: readonly YouTubeCaptionTrack[]) {
  try {
    const track = record(nativePlayer()?.getOption?.('captions', 'track'));
    const translation = text(record(track.translationLanguage).languageCode);
    if (translation) return tracks.find((item) => item.language === translation);
    const vss = text(track.vssId || track.id);
    const language = text(track.languageCode);
    const sameLanguage = tracks.filter((item) => item.language === language);
    return (
      tracks.find((item) => vss && item.vssId === vss) ??
      sameLanguage.find((item) => item.kind === text(track.kind)) ??
      sameLanguage[0]
    );
  } catch {
    return undefined;
  }
}

function captionsButton() {
  return nativePlayer()?.querySelector<HTMLButtonElement>('.ytp-subtitles-button');
}

export function captionsAreOff() {
  return captionsButton()?.getAttribute('aria-pressed') === 'false';
}

export function setPlaybackTrack(track: YouTubeCaptionTrack) {
  try {
    const player = nativePlayer();
    if (!player?.setOption) return false;
    if (captionsAreOff()) captionsButton()?.click();
    const nativeTracks = player.getOption?.('captions', 'tracklist');
    const list: unknown[] = Array.isArray(nativeTracks) ? nativeTracks : [];
    const exact = list.find((item) => track.vssId && record(item).vssId === track.vssId);
    const match =
      exact ??
      list.find((item) => record(item).languageCode === track.language && text(record(item).kind) === track.kind);
    if (!match && !list.length) player.loadModule?.('captions');
    player.setOption(
      'captions',
      'track',
      match ?? {
        languageCode: track.language,
        ...(track.kind ? { kind: track.kind } : {}),
        ...(track.vssId ? { vssId: track.vssId } : {}),
      },
    );
    return true;
  } catch {
    return false;
  }
}

export function reloadPlaybackTrack() {
  try {
    nativePlayer()?.setOption?.('captions', 'reload', true);
  } catch {
    /* The native player may still be changing videos. */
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
