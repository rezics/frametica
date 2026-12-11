import { players } from '@frametica/contracts';
import type { CaptionCue, CaptionFormat } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Select } from '@frametica/ui/select';
import { createUiSurface } from '@frametica/ui/surface';
import { toolsPanel } from '@frametica/ui/tools';
import { Captions, Check, ChevronDown, Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { captionFile } from '../caption-export';
import { observeDocument, onNextFrame } from '../shared/dom';
import { downloadBlob } from '../shared/download';
import { readCues, youtubeTranscript } from '../youtube-captions';
import { currentTrack, loadTracks, readTrack } from '../youtube-captions/tracks';
import type { YouTubeCaptionTrack } from '../youtube-captions/tracks';

const formats = [
  { label: 'WebVTT (.vtt)', value: 'vtt' },
  { label: 'SubRip (.srt)', value: 'srt' },
  { label: 'Plain text (.txt)', value: 'txt' },
] as const;
const nativeLanguage = { label: 'YouTube transcript', value: 'native' };
const chevron = <ChevronDown size={14} aria-hidden="true" />;
const check = <Check size={14} aria-hidden="true" />;

function nativeRows(panel: HTMLElement) {
  const cueSelector = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
  const cues = [...panel.querySelectorAll<HTMLElement>(cueSelector)];
  for (let group = cues[0]?.parentElement; group && group !== panel; group = group.parentElement) {
    if (group.querySelector('[role="tab"], input, select')) break;
    if (group.querySelectorAll(cueSelector).length === cues.length) return [group];
  }
  return cues;
}

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  const unit = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours ? `${hours}:${unit(minutes)}:${unit(seconds % 60)}` : `${minutes}:${unit(seconds % 60)}`;
}

function TranscriptTools({
  panel,
  mediaId,
  portal,
  hideNative,
}: {
  panel: HTMLElement;
  mediaId: string;
  portal: HTMLElement;
  hideNative: () => (() => void) | undefined;
}) {
  const [native, setNative] = useState(() => readCues(panel));
  const [tracks, setTracks] = useState<YouTubeCaptionTrack[]>([]);
  const [language, setLanguage] = useState('native');
  const [alternate, setAlternate] = useState<CaptionCue[]>();
  const [format, setFormat] = useState<CaptionFormat>('vtt');
  const [status, setStatus] = useState('');
  const loading = language !== 'native' && !alternate;
  const cues = language === 'native' ? native : (alternate ?? []);
  const track = tracks.find((item) => item.id === language);

  useEffect(() => {
    const observer = new MutationObserver(() => setNative(readCues(panel)));
    observer.observe(panel, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [panel]);

  useEffect(() => {
    const abort = new AbortController();
    void loadTracks(mediaId, abort.signal).then(
      (items) => {
        if (abort.signal.aborted) return;
        setTracks(items);
        const selected = currentTrack(items);
        if (selected) setLanguage((value) => (value === 'native' ? selected.id : value));
      },
      () => {
        /* The visible transcript works without player metadata. */
      },
    );
    return () => abort.abort();
  }, [mediaId]);

  useEffect(() => {
    if (!track) return;
    const abort = new AbortController();
    void readTrack(track, abort.signal).then(
      (items) => {
        if (!abort.signal.aborted) setAlternate(items);
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        setLanguage('native');
        setStatus(error instanceof Error ? error.message : 'Could not load this subtitle language.');
      },
    );
    return () => abort.abort();
  }, [track]);

  useEffect(() => {
    if (alternate) return hideNative();
  }, [hideNative, alternate]);

  const nativePicker = panel.querySelector<HTMLElement>(
    'ytd-transcript-footer-renderer button, ytd-transcript-language-menu-renderer button',
  );
  const languages = [nativeLanguage, ...tracks.map(({ id, label }) => ({ value: id, label }))];
  function select(value: string) {
    if (language === value) return;
    setAlternate(undefined);
    setLanguage(value);
    setStatus('');
  }
  function availableCues() {
    const search = panel.querySelector<HTMLInputElement>(
      'input[type="search"], input[role="searchbox"], #search-input input',
    );
    if (language === 'native' && search?.value.trim())
      throw new Error('Clear the YouTube transcript search to export all subtitles.');
    return cues;
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        availableCues()
          .map(({ text }) => text)
          .join('\n'),
      );
      setStatus('Transcript copied.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not copy the transcript.');
    }
  }
  function save() {
    try {
      const { blob, filename } = captionFile(availableCues(), mediaId, format, track?.language);
      downloadBlob(blob, filename);
      setStatus(`Downloaded ${format.toUpperCase()}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not export subtitles.');
    }
  }
  return (
    <div className="min-w-0 border-b border-border bg-background px-3 py-2.5 text-xs">
      <div className="mb-2 flex items-center gap-1.5 font-semibold">
        <Captions size={14} aria-hidden="true" />
        Subtitle tools
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {languages.length > 1 && (
          <>
            <span className="sr-only" id="fm-transcript-language-label">
              Subtitle language
            </span>
            <Select
              id="fm-transcript-language"
              labelId="fm-transcript-language-label"
              items={languages}
              portal={portal}
              value={language}
              onChange={select}
              chevron={chevron}
              check={check}
            />
          </>
        )}
        {nativePicker && (
          <Button type="button" size="sm" variant="outline" onClick={() => nativePicker.click()}>
            YouTube languages
          </Button>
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
          onChange={setFormat}
          chevron={chevron}
          check={check}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading || !cues.length}
          onClick={() => {
            void copy();
          }}
        >
          <Copy size={14} aria-hidden="true" />
          Copy text
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={loading || !cues.length} onClick={save}>
          <Download size={14} aria-hidden="true" />
          Download subtitles
        </Button>
      </div>
      <p role="status" className="mt-1 text-muted-foreground empty:sr-only">
        {loading ? 'Loading subtitle track…' : status}
      </p>
      {alternate && (
        <ol
          data-frametica-transcript-alternate
          aria-label="Selected subtitle track"
          className="mt-2 max-h-[min(45dvh,360px)] space-y-1 overflow-auto"
        >
          {alternate.map(({ startMs, text }, index) => (
            <li key={`${startMs}-${index}`} className="grid grid-cols-[auto_1fr] gap-2 rounded-md bg-muted px-2.5 py-2">
              <time className="min-w-8 font-mono text-muted-foreground">{formatTime(startMs)}</time>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [youtubeTranscript, players, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const transcript = ctx.get(youtubeTranscript);
    let mounted: { panel: HTMLElement; mediaId: string; host: HTMLElement; dispose: () => void } | undefined;
    let pending: AbortController | undefined;
    let toast: ReturnType<typeof createUiSurface> | undefined;
    let timer = 0;
    const styles = document.createElement('style');
    styles.textContent = '[data-frametica-native-cues-hidden] { display: none !important; }';
    document.head.append(styles);

    function detach() {
      mounted?.dispose();
      mounted = undefined;
    }
    function refresh() {
      const player = service.current();
      const panel = player && transcript.current(player);
      if (mounted?.panel === panel && mounted?.mediaId === player?.mediaId && mounted?.host.isConnected) return;
      detach();
      if (!player || !panel) return;
      const body = panel.querySelector<HTMLElement>(':scope > #content') ?? undefined;
      const host = document.createElement('div');
      host.dataset.frameticaTranscriptTools = '';
      host.style.flex = '0 0 auto';
      if (body) body.before(host);
      else panel.prepend(host);
      const ui = createUiSurface(host);
      mounted = { panel, mediaId: player.mediaId, host, dispose: () => ui.dispose() };
      const hideNative = () => {
        const rows = nativeRows(panel);
        for (const row of rows) row.setAttribute('data-frametica-native-cues-hidden', '');
        return () => {
          for (const row of rows) row.removeAttribute('data-frametica-native-cues-hidden');
        };
      };
      ui.render(<TranscriptTools panel={panel} mediaId={player.mediaId} portal={ui.portal} hideNative={hideNative} />);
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
      styles.remove();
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
