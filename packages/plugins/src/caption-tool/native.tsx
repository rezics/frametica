import { players, preferences } from '@frametica/contracts';
import type { CaptionCue, CaptionFormat, Player, PreferencesService } from '@frametica/contracts';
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

type Message = readonly [english: string, chinese: string];
const chevron = <ChevronDown size={14} aria-hidden="true" />;
const check = <Check size={14} aria-hidden="true" />;
const searchSelector =
  'yt-search-input-view-model textarea, input[type="search"], input[role="searchbox"], #search-input input';

function SubtitlePane({
  panel,
  player,
  active,
  portal,
  settings,
  stream,
  choose,
}: {
  panel: HTMLElement;
  player: Player;
  active: boolean;
  portal: HTMLElement;
  settings: PreferencesService;
  stream: ReturnType<typeof watchPlaybackCaptions>;
  choose: (track: YouTubeCaptionTrack, tracks: readonly YouTubeCaptionTrack[], signal: AbortSignal) => Promise<boolean>;
}) {
  const { mediaId } = player;
  const { language } = useSyncExternalStore(settings.watch, settings.get).appearance;
  const chinese = language === 'zh';
  const t = (en: string, zh: string) => (chinese ? zh : en);
  const formats = [
    { label: 'WebVTT (.vtt)', value: 'vtt' },
    { label: 'SubRip (.srt)', value: 'srt' },
    { label: t('Plain text (.txt)', '纯文本 (.txt)'), value: 'txt' },
  ] as const;
  const [native, setNative] = useState<CaptionCue[]>([]);
  const [tracks, setTracks] = useState<YouTubeCaptionTrack[]>([]);
  const [track, setTrack] = useState<YouTubeCaptionTrack>();
  const [switching, setSwitching] = useState(false);
  const [lateTrack, setLateTrack] = useState<string>();
  const request = useRef<AbortController>(null);
  const [format, setFormat] = useState<CaptionFormat>('vtt');
  const [status, setStatus] = useState<Message>();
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
        setStatus(undefined);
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
    setStatus(undefined);
    setLateTrack(undefined);
    try {
      const confirmed = await choose(next, tracks, abort.signal);
      if (abort.signal.aborted) return;
      if (confirmed) setTrack(next);
      else
        setStatus([
          'YouTube did not switch tracks. Try its Subtitles/CC menu.',
          'YouTube 未切换字幕，请在播放器的字幕菜单中选择语言。',
        ]);
    } catch {
      if (!abort.signal.aborted) setStatus(['Could not switch the playback subtitles.', '无法切换播放字幕。']);
    } finally {
      request.current = null;
      if (!abort.signal.aborted) setSwitching(false);
    }
  }
  async function copy() {
    if (!cues?.length) return;
    try {
      await navigator.clipboard.writeText(cues.map(({ text }) => text).join('\n'));
      setStatus(['Subtitles copied.', '字幕已复制。']);
    } catch (error) {
      setStatus([
        error instanceof Error ? error.message : 'Could not copy subtitles.',
        '无法复制字幕，请检查剪贴板权限。',
      ]);
    }
  }
  function save() {
    if (!cues?.length) return;
    try {
      const { blob, filename } = captionFile(cues, mediaId, format, track?.language);
      downloadBlob(blob, filename);
      setStatus([`Downloaded ${format.toUpperCase()}.`, `已下载 ${format.toUpperCase()} 字幕。`]);
    } catch (error) {
      setStatus([error instanceof Error ? error.message : 'Could not export subtitles.', '无法导出字幕。']);
    }
  }
  return (
    <div lang={language} className="flex h-full min-h-0 min-w-0 flex-col gap-2 px-4 pt-2 pb-1 text-sm">
      <div className="fm-transcript-actions" data-language={languages.length ? '' : undefined}>
        {!!languages.length && (
          <>
            <span className="sr-only" id="fm-transcript-language-label">
              {t('Subtitle language', '字幕语言')}
            </span>
            <Select
              id="fm-transcript-language"
              labelId="fm-transcript-language-label"
              items={languages}
              portal={portal}
              value={track?.id ?? null}
              placeholder={t('Subtitle language', '字幕语言')}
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
          {t('Subtitle download format', '字幕下载格式')}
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
          aria-label={t('Copy text', '复制文本')}
          title={t('Copy text', '复制文本')}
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
          aria-label={t('Download subtitles', '下载字幕')}
          title={t('Download subtitles', '下载字幕')}
          disabled={switching || loading || !cues?.length}
          onClick={save}
        >
          <Download size={17} aria-hidden="true" />
        </Button>
      </div>
      <p role="status" className="shrink-0 text-xs text-muted-foreground empty:sr-only">
        {switching
          ? t('Switching playback subtitles…', '正在切换播放字幕…')
          : delayed
            ? t(
                'The player selected this track. Its subtitle text has not arrived yet.',
                '播放器已选择此语言，字幕文本尚未加载。',
              )
            : loading
              ? t('Waiting for playback subtitles…', '正在等待播放字幕…')
              : status && t(...status)}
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
          {t('Reload playback subtitles', '重新加载播放字幕')}
        </Button>
      )}
      <PlaybackTranscript
        player={player}
        cues={cues}
        active={active}
        chinese={chinese}
        showLiveCaption={!!track}
        emptyMessage={tracks.length && !track ? t('Choose a subtitle language.', '请选择字幕语言。') : undefined}
      />
    </div>
  );
}

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [youtubeTranscript, youtubeControls, players, preferences, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const transcript = ctx.get(youtubeTranscript);
    const controls = ctx.get(youtubeControls);
    const tools = ctx.get(toolsPanel);
    let removeTool: (() => void) | undefined;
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
      // The transcript panel belongs to the watch page that remains behind Shorts.
      if (player?.root.id === 'shorts-player') {
        pending?.abort();
        subtitleSelection = undefined;
        detach();
        removeTool?.();
        removeTool = undefined;
        return;
      }
      removeTool ??= tools.add({
        id: 'captions',
        label: 'View subtitles',
        zh: '查看字幕',
        icon: <Captions size={17} aria-hidden="true" />,
        open() {
          void open();
        },
      });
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
      const tabs = mountSubtitleTab(panel, body, host, settings, (active) => {
        subtitleSelection = active ? player : undefined;
        ui.render(
          <SubtitlePane
            panel={panel}
            player={player}
            active={active}
            settings={settings}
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
            {error instanceof Error
              ? error.message
              : settings.get().appearance.language === 'zh'
                ? '无法打开字幕。'
                : 'Could not open subtitles.'}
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
      removeTool?.();
      detach();
      window.clearTimeout(timer);
      toast?.dispose();
      style.remove();
    });
    refresh();
  },
});
