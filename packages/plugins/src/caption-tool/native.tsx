import { players } from '@frametica/contracts';
import type { CaptionCue, CaptionFormat, Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Select } from '@frametica/ui/select';
import { createUiSurface } from '@frametica/ui/surface';
import { toolsPanel } from '@frametica/ui/tools';
import { Captions, Check, ChevronDown, Copy, Download } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { captionFile } from '../caption-export';
import { observeDocument, onNextFrame } from '../shared/dom';
import { downloadBlob } from '../shared/download';
import { readCues, youtubeTranscript } from '../youtube-captions';
import { watchPlaybackCaptions } from '../youtube-captions/playback-cues';
import { choosePlaybackTrack } from '../youtube-captions/playback-selection';
import { captionsAreOff, currentTrack, loadTracks, reloadPlaybackTrack } from '../youtube-captions/tracks';
import type { YouTubeCaptionTrack } from '../youtube-captions/tracks';
import { youtubeControls } from '../youtube-toolbar-slots';
import { PlaybackTranscript } from './playback';

const formats = [
  { label: 'WebVTT (.vtt)', value: 'vtt' },
  { label: 'SubRip (.srt)', value: 'srt' },
  { label: 'Plain text (.txt)', value: 'txt' },
] as const;
const chevron = <ChevronDown size={14} aria-hidden="true" />;
const check = <Check size={14} aria-hidden="true" />;
const searchSelector =
  'yt-search-input-view-model textarea, input[type="search"], input[role="searchbox"], #search-input input';

function TranscriptTools({
  panel,
  player,
  portal,
  stream,
  choose,
}: {
  panel: HTMLElement;
  player: Player;
  portal: HTMLElement;
  stream: ReturnType<typeof watchPlaybackCaptions>;
  choose: (track: YouTubeCaptionTrack, tracks: readonly YouTubeCaptionTrack[], signal: AbortSignal) => Promise<boolean>;
}) {
  const { mediaId } = player;
  const [native, setNative] = useState<CaptionCue[]>([]);
  const [nativeQuery, setNativeQuery] = useState<string>();
  const [tracks, setTracks] = useState<YouTubeCaptionTrack[]>([]);
  const [track, setTrack] = useState<YouTubeCaptionTrack>();
  const [switching, setSwitching] = useState(false);
  const [lateTrack, setLateTrack] = useState<string>();
  const request = useRef<AbortController>(null);
  const [format, setFormat] = useState<CaptionFormat>('vtt');
  const [status, setStatus] = useState('');
  const alternate = useSyncExternalStore(stream.watch, () => (track ? stream.get(mediaId, track) : undefined));
  const cues: readonly CaptionCue[] = track ? (alternate ?? []) : native;
  const loading = !!track && !alternate;
  const delayed = loading && track.id === lateTrack;

  useEffect(() => {
    const controller = new AbortController();
    const readSearch = () => panel.querySelector<HTMLInputElement | HTMLTextAreaElement>(searchSelector)?.value;
    const update = () => {
      const query = readSearch();
      setNativeQuery(query);
      if (!query?.trim()) {
        const cues = readCues(panel);
        if (cues.length) setNative(cues);
      }
    };
    const observer = new MutationObserver(update);
    observer.observe(panel, { childList: true, subtree: true, characterData: true });
    const searchChanged = () => setNativeQuery(readSearch());
    panel.addEventListener('input', searchChanged, { capture: true, signal: controller.signal });
    panel.addEventListener('click', searchChanged, { signal: controller.signal });
    update();
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, [panel]);

  useEffect(() => {
    const abort = new AbortController();
    void loadTracks(mediaId, abort.signal).then(
      (items) => {
        if (abort.signal.aborted) return;
        setTracks(items);
        const selected = !captionsAreOff() && currentTrack(items);
        if (selected) {
          setTrack(selected);
          if (!stream.get(mediaId, selected)) reloadPlaybackTrack();
        }
      },
      () => {
        /* The visible transcript works without player metadata. */
      },
    );
    return () => abort.abort();
  }, [mediaId, stream]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (request.current) return;
      const actual = captionsAreOff() ? undefined : currentTrack(tracks);
      if (actual?.id !== track?.id) {
        setTrack(actual);
        setStatus('');
        setLateTrack(undefined);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [track, tracks]);

  useEffect(() => {
    if (track && !alternate && !switching && lateTrack !== track.id) {
      const timer = window.setTimeout(() => setLateTrack(track.id), 5000);
      return () => window.clearTimeout(timer);
    }
  }, [track, alternate, switching, lateTrack]);

  useEffect(() => () => request.current?.abort(), []);

  const languages = tracks.map(({ id, label }) => ({ value: id, label }));
  if (track && !tracks.some(({ id }) => id === track.id)) languages.push({ value: track.id, label: track.label });
  async function select(value: string) {
    const next = tracks.find((item) => item.id === value);
    if (!next || track?.id === value || request.current) return;
    const abort = new AbortController();
    request.current = abort;
    setSwitching(true);
    setStatus('');
    setLateTrack(undefined);
    try {
      const confirmed = await choose(next, tracks, abort.signal);
      if (abort.signal.aborted) return;
      if (confirmed) setTrack(next);
      else setStatus('YouTube did not switch tracks. Try its Subtitles/CC menu.');
    } catch {
      if (!abort.signal.aborted) setStatus('Could not switch the playback subtitles.');
    } finally {
      request.current = null;
      if (!abort.signal.aborted) setSwitching(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(cues.map(({ text }) => text).join('\n'));
      setStatus('Transcript copied.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not copy the transcript.');
    }
  }
  function save() {
    try {
      const { blob, filename } = captionFile(cues, mediaId, format, track?.language);
      downloadBlob(blob, filename);
      setStatus(`Downloaded ${format.toUpperCase()}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not export subtitles.');
    }
  }
  return (
    <div className="min-w-0 px-3 pt-1 pb-2 text-xs">
      <div className="fm-transcript-actions" data-language={languages.length ? '' : undefined}>
        {!!languages.length && (
          <>
            <span className="sr-only" id="fm-transcript-language-label">
              Subtitle language
            </span>
            <Select
              id="fm-transcript-language"
              labelId="fm-transcript-language-label"
              items={languages}
              portal={portal}
              value={track?.id ?? null}
              placeholder="Subtitle language"
              compact
              onChange={(value) => {
                void select(value);
              }}
              disabled={switching}
              chevron={chevron}
              check={check}
            />
          </>
        )}
        <span className="sr-only" id="fm-transcript-format-label">
          Subtitle download format
        </span>
        <Select
          id="fm-transcript-format"
          labelId="fm-transcript-format-label"
          items={formats}
          portal={portal}
          value={format}
          compact
          onChange={setFormat}
          chevron={chevron}
          check={check}
        />
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-label="Copy text"
          disabled={switching || loading || !cues.length}
          onClick={() => {
            void copy();
          }}
        >
          <Copy size={17} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-label="Download subtitles"
          disabled={switching || loading || !cues.length}
          onClick={save}
        >
          <Download size={17} aria-hidden="true" />
        </Button>
      </div>
      <p role="status" className="mt-1 text-muted-foreground empty:sr-only">
        {switching
          ? 'Switching playback subtitles…'
          : delayed
            ? 'The player selected this track. Its subtitle text has not arrived yet.'
            : loading
              ? 'Waiting for playback subtitles…'
              : status}
      </p>
      {delayed && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={() => {
            setLateTrack(undefined);
            reloadPlaybackTrack();
          }}
        >
          Reload playback subtitles
        </Button>
      )}
      {!!track && <PlaybackTranscript key={track.id} player={player} cues={alternate} nativeQuery={nativeQuery} />}
    </div>
  );
}

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [youtubeTranscript, youtubeControls, players, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const transcript = ctx.get(youtubeTranscript);
    const controls = ctx.get(youtubeControls);
    const stream = watchPlaybackCaptions(() => service.current()?.mediaId, ctx.signal);
    let mounted:
      | { panel: HTMLElement; playerId: string; mediaId: string; host: HTMLElement; dispose: () => void }
      | undefined;
    let pending: AbortController | undefined;
    let toast: ReturnType<typeof createUiSurface> | undefined;
    let timer = 0;

    function detach() {
      mounted?.dispose();
      mounted = undefined;
    }
    function refresh() {
      const player = service.current();
      const panel = player && transcript.current(player);
      if (
        mounted?.panel === panel &&
        mounted?.mediaId === player?.mediaId &&
        mounted?.playerId === player?.id &&
        mounted?.host.isConnected
      )
        return;
      detach();
      if (!player || !panel) return;
      const body = panel.querySelector<HTMLElement>(':scope > #content') ?? undefined;
      const host = document.createElement('div');
      host.dataset.frameticaTranscriptTools = '';
      host.style.flex = '0 0 auto';
      if (body) body.before(host);
      else panel.prepend(host);
      const ui = createUiSurface(host);
      mounted = { panel, playerId: player.id, mediaId: player.mediaId, host, dispose: () => ui.dispose() };
      ui.render(
        <TranscriptTools
          panel={panel}
          player={player}
          portal={ui.portal}
          stream={stream}
          choose={(track, tracks, signal) =>
            service.current()?.mediaId === player.mediaId
              ? choosePlaybackTrack(player, () => controls.settings(player), track, tracks, signal)
              : Promise.resolve(false)
          }
        />,
      );
    }

    async function open() {
      const player = service.current();
      if (!player) return;
      pending?.abort();
      const request = new AbortController();
      pending = request;
      try {
        await transcript.open(player, request.signal);
        if (!request.signal.aborted) refresh();
      } catch (error) {
        if (request.signal.aborted) return;
        toast?.dispose();
        const host = document.createElement('div');
        document.body.append(host);
        const ui = createUiSurface(host);
        toast = ui;
        ui.render(
          <div
            role="alert"
            className="fixed right-5 bottom-5 z-[2147483100] max-w-xs rounded-xl border border-border bg-background p-3 text-sm shadow-surface"
          >
            {error instanceof Error ? error.message : 'Could not open subtitles.'}
          </div>,
        );
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          ui.dispose();
          if (toast === ui) toast = undefined;
        }, 5500);
      }
    }

    const schedule = onNextFrame(refresh, ctx.signal);
    observeDocument(schedule, ctx.signal, ['visibility', 'hidden', 'video-id', 'aria-selected']);
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(() => {
      pending?.abort();
      detach();
      window.clearTimeout(timer);
      toast?.dispose();
    });
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'captions',
        label: 'View subtitles',
        icon: <Captions size={17} aria-hidden="true" />,
        open() {
          void open();
        },
      }),
    );
    schedule();
  },
});
