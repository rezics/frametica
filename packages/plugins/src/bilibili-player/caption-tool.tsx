import { players, preferences, readCaptions } from '@frametica/contracts';
import type { CaptionCue, CaptionFormat, Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Select } from '@frametica/ui/select';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Captions, Check, ChevronDown, Copy, Download, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { captionFile } from '../caption-export';
import { PlaybackTranscript } from '../caption-tool/playback';
import { downloadBlob } from '../shared/download';
import { subtitleTracks } from './captions';
import type { SubtitleTrack } from './captions';

const formats = [
  { label: 'WebVTT', value: 'vtt' },
  { label: 'SRT', value: 'srt' },
  { label: 'TXT', value: 'txt' },
] as const;
const selectIcons = {
  chevron: <ChevronDown size={15} aria-hidden="true" />,
  check: <Check size={15} aria-hidden="true" />,
};

export const bilibiliCaptionTool = definePlugin({
  id: 'bilibili-caption-tool',
  requires: [players, preferences, readCaptions, subtitleTracks, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const read = ctx.get(readCaptions);
    const tracks = ctx.get(subtitleTracks);
    const modal = createModal('captions');
    let opened: Player | undefined;

    function CaptionsViewer({ player, ...mount }: ModalMount & { player: Player }) {
      const zh = useSyncExternalStore(settings.watch, settings.get).appearance.language === 'zh';
      const [items, setItems] = useState<SubtitleTrack[]>();
      const [track, setTrack] = useState<SubtitleTrack>();
      const [cues, setCues] = useState<readonly CaptionCue[]>();
      const [format, setFormat] = useState<CaptionFormat>('vtt');
      const [status, setStatus] = useState('');
      const [failed, setFailed] = useState(false);
      const [attempt, setAttempt] = useState(0);
      useEffect(() => {
        const request = new AbortController();
        void tracks.list(player, request.signal).then(
          (entries) => {
            if (request.signal.aborted) return;
            setItems(entries);
            setTrack(entries[0]);
          },
          () => {
            if (!request.signal.aborted) setFailed(true);
          },
        );
        return () => request.abort();
      }, [player, attempt]);
      useEffect(() => {
        if (!track) return;
        const request = new AbortController();
        tracks.choose(player, track);
        void read(player.id, request.signal).then(
          (result) => {
            if (!request.signal.aborted) setCues(result.cues);
          },
          () => {
            if (!request.signal.aborted) setFailed(true);
          },
        );
        return () => request.abort();
      }, [track, player]);

      const loading = !failed && (!items || (track && !cues));
      const noCues = (!items?.length || !cues?.length) && !loading && !failed;
      const language = zh ? '字幕语言' : 'Subtitle language';
      function changeTrack(next?: SubtitleTrack) {
        if (next && next.id === track?.id) return;
        setFailed(false);
        setStatus('');
        setCues(undefined);
        setTrack(next);
      }
      async function copy() {
        if (!cues?.length) return;
        try {
          await navigator.clipboard.writeText(cues.map((cue) => cue.text).join('\n'));
          setStatus(zh ? '已复制字幕。' : 'Subtitles copied.');
        } catch {
          setStatus(zh ? '复制失败。' : 'Could not copy subtitles.');
        }
      }
      function save() {
        if (!cues?.length) return;
        try {
          const file = captionFile(cues, player.mediaId, format, track?.language);
          downloadBlob(file.blob, file.filename);
          setStatus(zh ? '已导出字幕。' : 'Subtitles exported.');
        } catch {
          setStatus(zh ? '无法导出字幕。' : 'Could not export subtitles.');
        }
      }
      return (
        <Viewer
          {...mount}
          zh={zh}
          title={zh ? '视频字幕' : 'Video subtitles'}
          closeIcon={<X size={20} aria-hidden="true" />}
        >
          <div className="flex min-h-0 flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="sr-only" id="fm-bili-language-label">
                {language}
              </span>
              <Select
                {...selectIcons}
                id="fm-bili-language"
                labelId="fm-bili-language-label"
                items={(items ?? []).map((item) => ({ label: item.label, value: item.id }))}
                value={track?.id ?? null}
                disabled={!items?.length}
                placeholder={language}
                portal={mount.portal}
                onChange={(id) => changeTrack(items?.find((item) => item.id === id))}
              />
              <span className="sr-only" id="fm-bili-format-label">
                {zh ? '字幕格式' : 'Subtitle download format'}
              </span>
              <Select
                {...selectIcons}
                id="fm-bili-format"
                labelId="fm-bili-format-label"
                items={formats}
                value={format}
                portal={mount.portal}
                onChange={setFormat}
              />
              <Button
                type="button"
                className="sm:ml-auto"
                variant="outline"
                disabled={!cues?.length}
                onClick={() => void copy()}
              >
                <Copy size={16} aria-hidden="true" />
                {zh ? '复制文本' : 'Copy text'}
              </Button>
              <Button type="button" disabled={!cues?.length} onClick={save}>
                <Download size={16} aria-hidden="true" />
                {zh ? '下载字幕' : 'Download subtitles'}
              </Button>
            </div>
            {failed || noCues ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3">
                <p role={failed ? 'alert' : 'status'}>
                  {failed
                    ? zh
                      ? '未能读取字幕，请检查网络或登录状态。'
                      : 'Could not read subtitles. Check your connection or sign-in status.'
                    : zh
                      ? '当前视频没有可用字幕。'
                      : 'No subtitles are available for this video.'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setItems(undefined);
                    changeTrack();
                    setAttempt((n) => n + 1);
                  }}
                >
                  {zh ? '重试' : 'Retry'}
                </Button>
              </div>
            ) : (
              <p role="status" className="text-sm text-muted-foreground empty:sr-only">
                {loading ? (zh ? '正在读取字幕…' : 'Loading subtitles…') : status}
              </p>
            )}
            {!!cues?.length && (
              <div className="flex h-[min(56dvh,520px)] min-h-0 flex-col gap-2">
                <PlaybackTranscript active player={player} cues={cues} showLiveCaption={false} chinese={zh} />
              </div>
            )}
          </div>
        </Viewer>
      );
    }
    ctx.onDispose(
      service.watch(() => {
        const current = service.current();
        if (opened && (opened.mediaId !== current?.mediaId || opened.id !== current?.id)) {
          opened = undefined;
          modal.dispose();
        }
      }),
    );
    ctx.onDispose(modal.dispose);
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'captions',
        label: 'View subtitles',
        zh: '查看字幕',
        icon: <Captions size={17} aria-hidden="true" />,
        open() {
          const player = service.current();
          if (!player) return;
          opened = player;
          modal.open((mount) => <CaptionsViewer {...mount} player={player} />);
        },
      }),
    );
  },
});
