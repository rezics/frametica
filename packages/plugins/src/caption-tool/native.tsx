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
import { isExpandedPanel, readCues, youtubeTranscript } from '../youtube-captions';
import { watchPlaybackCaptions } from '../youtube-captions/playback-cues';
import { choosePlaybackTrack } from '../youtube-captions/playback-selection';
import { captionsAreOff, currentTrack, loadTracks, reloadPlaybackTrack } from '../youtube-captions/tracks';
import type { YouTubeCaptionTrack } from '../youtube-captions/tracks';
import { youtubeControls } from '../youtube-toolbar-slots';
import { PlaybackTranscript } from './playback';
import { mountSubtitleTab, subtitleTabStyle } from './tabs';

const formats = [
  { label: 'WebVTT (.vtt)', value: 'vtt' },
  { label: 'SubRip (.srt)', value: 'srt' },
  { label: 'Plain text (.txt)', value: 'txt' },
] as const;
const chevron = <ChevronDown size={14} aria-hidden="true" />;
const check = <Check size={14} aria-hidden="true" />;
const searchSelector =
  'yt-search-input-view-model textarea, input[type="search"], input[role="searchbox"], #search-input input';

function SubtitlePane({
  panel,
  player,
  active,
  portal,
  stream,
  choose,
}: {
  panel: HTMLElement;
  player: Player;
  active: boolean;
  portal: HTMLElement;
  stream: ReturnType<typeof watchPlaybackCaptions>;
  choose: (track: YouTubeCaptionTrack, tracks: readonly YouTubeCaptionTrack[], signal: AbortSignal) => Promise<boolean>;
}) {
  const { mediaId } = player;
  const [native, setNative] = useState<CaptionCue[]>([]);
  const [tracks, setTracks] = useState<YouTubeCaptionTrack[]>([]);
  const [track, setTrack] = useState<YouTubeCaptionTrack>();
  const [switching, setSwitching] = useState(false);
  const [lateTrack, setLateTrack] = useState<string>();
  const request = useRef<AbortController>(null);
  const [format, setFormat] = useState<CaptionFormat>('vtt');
  const [status, setStatus] = useState('');
  const captured = useSyncExternalStore(stream.watch, () => (track ? stream.get(mediaId, track) : undefined));
  const cues = track ? captured : tracks.length ? undefined : native;
  const loading = !!track && !captured;
  const delayed = loading && track.id === lateTrack;

  useEffect(() => {
    const update = () => {
      if (!panel.querySelector<HTMLInputElement | HTMLTextAreaElement>(searchSelector)?.value.trim()) {
        const cues = readCues(panel);
        if (cues.length) setNative(cues);
      }
    };
    const observer = new MutationObserver(update);
    observer.observe(panel, { childList: true, subtree: true, characterData: true });
    update();
    return () => observer.disconnect();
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
    if (track && !captured && !switching && lateTrack !== track.id) {
      const timer = window.setTimeout(() => setLateTrack(track.id), 5000);
      return () => window.clearTimeout(timer);
    }
  }, [track, captured, switching, lateTrack]);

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
    if (!cues?.length) return;
    try {
      await navigator.clipboard.writeText(cues.map(({ text }) => text).join('\n'));
      setStatus('Subtitles copied.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not copy subtitles.');
    }
  }
  function save() {
    if (!cues?.length) return;
    try {
      const { blob, filename } = captionFile(cues, mediaId, format, track?.language);
      downloadBlob(blob, filename);
      setStatus(`Downloaded ${format.toUpperCase()}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not export subtitles.');
    }
  }
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-2 px-4 pt-2 pb-1 text-sm">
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
          disabled={switching || loading || !cues?.length}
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
          disabled={switching || loading || !cues?.length}
          onClick={save}
        >
          <Download size={17} aria-hidden="true" />
        </Button>
      </div>
      <p role="status" className="shrink-0 text-xs text-muted-foreground empty:sr-only">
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
          className="self-start"
          onClick={() => {
            setLateTrack(undefined);
            reloadPlaybackTrack();
          }}
        >
          Reload playback subtitles
        </Button>
      )}
      <PlaybackTranscript
        player={player}
        cues={cues}
        active={active}
        showLiveCaption={!!track}
        emptyMessage={tracks.length && !track ? 'Choose a subtitle language.' : undefined}
      />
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
      | {
          panel: HTMLElement;
          playerId: string;
          mediaId: string;
          host: HTMLElement;
          tabs: ReturnType<typeof mountSubtitleTab>;
          dispose: () => void;
        }
      | undefined;
    let pending: AbortController | undefined;
    let subtitleSelection: Pick<Player, 'id' | 'mediaId'> | undefined;
    let toast: ReturnType<typeof createUiSurface> | undefined;
    let timer = 0;
    const style = document.createElement('style');
    style.textContent = subtitleTabStyle;
    document.head.append(style);

    function detach() {
      mounted?.dispose();
      mounted = undefined;
    }
    function refresh() {
      const player = service.current();
      const existing = mounted?.mediaId === player?.mediaId && mounted?.playerId === player?.id ? mounted : undefined;
      const panel =
        player &&
        (transcript.current(player, true) ??
          (existing?.panel.isConnected && isExpandedPanel(existing.panel) ? existing.panel : undefined));
      // YouTube may replace the native tab bar after expanding the panel.
      if (
        subtitleSelection &&
        (subtitleSelection.mediaId !== player?.mediaId || subtitleSelection.id !== player?.id || (existing && !panel))
      )
        subtitleSelection = undefined;
      if (existing && existing.panel === panel && existing.host.isConnected && existing.tabs.attached()) {
        existing.tabs.refresh();
        if (subtitleSelection) existing.tabs.select();
        return existing;
      }
      detach();
      if (!player || !panel) return;
      const body = panel.querySelector<HTMLElement>(':scope > #content');
      if (!body) return;
      const host = document.createElement('div');
      host.id = 'frametica-subtitle-panel';
      host.dataset.frameticaSubtitlePanel = '';
      host.hidden = true;
      host.setAttribute('role', 'tabpanel');
      host.setAttribute('aria-labelledby', 'frametica-subtitle-tab');
      body.append(host);
      const ui = createUiSurface(host);
      const tabs = mountSubtitleTab(panel, body, host, (active) => {
        subtitleSelection = active ? player : undefined;
        ui.render(
          <SubtitlePane
            panel={panel}
            player={player}
            active={active}
            portal={ui.portal}
            stream={stream}
            choose={(track, tracks, signal) =>
              service.current()?.mediaId === player.mediaId
                ? choosePlaybackTrack(player, () => controls.settings(player), track, tracks, signal)
                : Promise.resolve(false)
            }
          />,
        );
      });
      mounted = {
        panel,
        playerId: player.id,
        mediaId: player.mediaId,
        host,
        tabs,
        dispose() {
          tabs.dispose();
          ui.dispose();
        },
      };
      if (subtitleSelection) tabs.select();
      return mounted;
    }

    async function open() {
      const player = service.current();
      if (!player) return;
      pending?.abort();
      const request = new AbortController();
      pending = request;
      try {
        const current = refresh();
        if (current) {
          current.tabs.select();
          return;
        }
        await transcript.open(player, request.signal);
        const active = service.current();
        if (!request.signal.aborted && active?.id === player.id && active.mediaId === player.mediaId) {
          subtitleSelection = player;
          refresh();
        }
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
      } finally {
        if (pending === request) pending = undefined;
      }
    }

    const schedule = onNextFrame(refresh, ctx.signal);
    observeDocument(schedule, ctx.signal, ['visibility', 'hidden', 'video-id', 'aria-selected']);
    document.addEventListener(
      'click',
      (event) => {
        if (
          event.isTrusted &&
          event.target instanceof Element &&
          event.target.closest('ytd-video-description-transcript-section-renderer button')
        )
          mounted?.tabs.deselect();
      },
      { capture: true, signal: ctx.signal },
    );
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(() => {
      pending?.abort();
      detach();
      window.clearTimeout(timer);
      toast?.dispose();
      style.remove();
    });
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'captions',
        label: 'View subtitles',
        zh: '查看字幕',
        icon: <Captions size={17} aria-hidden="true" />,
        open() {
          void open();
        },
      }),
    );
    schedule();
  },
});
