import { captionProvider, players } from '@frametica/contracts';
import type { CaptionCue, Player } from '@frametica/contracts';
import { capability, definePlugin } from '@frametica/core';
import { assetUrl, getJson, resolveMedia } from './media';

export interface SubtitleTrack {
  id: string;
  label: string;
  language: string;
  load(signal: AbortSignal): Promise<readonly CaptionCue[]>;
}

interface SubtitleEntry {
  lan?: string;
  lan_doc?: string;
  subtitle_url?: string;
}

interface SubtitleBody {
  from?: number;
  to?: number;
  content?: string;
}

function parsedCue(start: unknown, end: unknown, content: unknown): CaptionCue[] {
  if (
    typeof start !== 'number' ||
    !Number.isFinite(start) ||
    start < 0 ||
    typeof content !== 'string' ||
    !content.trim()
  )
    return [];
  const startMs = Math.round(start * 1000);
  const endMs = typeof end === 'number' && Number.isFinite(end) && end > start ? Math.round(end * 1000) : undefined;
  if (!Number.isSafeInteger(startMs)) return [];
  return [{ startMs, endMs, text: content.trim() }];
}

function nativeTracks(player: Player): SubtitleTrack[] {
  const video = player.element;
  if (!(video instanceof HTMLVideoElement)) return [];
  return [...video.textTracks].flatMap((track, index) => {
    if (!['captions', 'subtitles'].includes(track.kind) || !track.cues?.length) return [];
    const cues = [...track.cues].flatMap((cue) => {
      if (!('text' in cue)) return [];
      return parsedCue(cue.startTime, cue.endTime, cue.text);
    });
    if (!cues.length) return [];
    return [
      {
        id: 'native-' + index,
        label: track.label || track.language || String(index + 1),
        language: track.language,
        load: () => Promise.resolve(cues),
      },
    ];
  });
}

async function tracksFor(player: Player, signal: AbortSignal): Promise<SubtitleTrack[]> {
  const native = nativeTracks(player);
  if (native.length) return native;
  const media = await resolveMedia(player, signal);
  if (!media.cid || (!media.aid && !media.bvid)) return [];
  const url = new URL('https://api.bilibili.com/x/player/wbi/v2');
  if (media.aid) url.searchParams.set('aid', media.aid);
  else if (media.bvid) url.searchParams.set('bvid', media.bvid);
  url.searchParams.set('cid', media.cid);
  const { code, data } = await getJson<{ code: number; data?: { subtitle?: { subtitles?: SubtitleEntry[] } } }>(
    url,
    signal,
  );
  if (code) throw new Error('Bilibili did not return subtitle information.');
  const entries = data?.subtitle?.subtitles;
  if (!Array.isArray(entries)) return [];
  const selected = player.root.querySelector<HTMLElement>('.bpx-player-ctrl-subtitle-language-item.bpx-state-active')
    ?.dataset.lan;
  return entries
    .flatMap((entry, index) => {
      const file = assetUrl(entry?.subtitle_url);
      if (!file) return [];
      const language = typeof entry.lan === 'string' ? entry.lan : '';
      return [
        {
          id: 'track-' + index,
          language,
          label: (typeof entry.lan_doc === 'string' && entry.lan_doc) || language || String(index + 1),
          async load(signal: AbortSignal) {
            const { body } = await getJson<{ body?: SubtitleBody[] }>(file, signal, 'asset');
            if (!Array.isArray(body)) throw new Error('Invalid subtitle format.');
            return body
              .flatMap((cue) => parsedCue(cue?.from, cue?.to, cue?.content))
              .sort((a, b) => a.startMs - b.startMs);
          },
        },
      ];
    })
    .sort((a, b) => Number(b.language === selected) - Number(a.language === selected));
}

export const subtitleTracks = capability<{
  list: typeof tracksFor;
  choose(player: Player, track: SubtitleTrack): void;
}>('bilibili.caption-tracks');

export const bilibiliCaptions = definePlugin({
  id: 'bilibili-captions',
  requires: [players],
  provides: [captionProvider, subtitleTracks],
  activate(ctx) {
    const service = ctx.get(players);
    let chosen: { id: string; mediaId: string; track: SubtitleTrack } | undefined;
    ctx.onDispose(
      service.watch(() => {
        const player = service.current();
        if (player?.id !== chosen?.id || player?.mediaId !== chosen?.mediaId) chosen = undefined;
      }),
    );
    ctx.provide(subtitleTracks, {
      list: tracksFor,
      choose({ id, mediaId }, track) {
        chosen = { id, mediaId, track };
      },
    });
    ctx.provide(captionProvider, {
      async read(player, signal) {
        const track =
          chosen && chosen.id === player.id && chosen.mediaId === player.mediaId
            ? chosen.track
            : (await tracksFor(player, signal))[0];
        signal.throwIfAborted();
        return track ? track.load(signal) : [];
      },
    });
  },
});
