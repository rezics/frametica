import { managedDownload, navigation, players } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import type { PluginContext } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Download, FileDown, MessageSquareText, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { resolveMedia } from '../bilibili-player/media';
import { downloadBlob } from '../shared/download';
import { getDanmaku, timestamp, toAss } from './danmaku';
import { enhancement, main } from './feature';
import { mediaFiles } from './media-files';
import type { MediaFile } from './media-files';

type Download = (url: URL, filename: string) => Promise<boolean>;

function attachTool(
  ctx: PluginContext,
  kind: 'danmaku' | 'media-download',
  label: string,
  zh: string,
  icon: ReactNode,
  render: (player: Player, mount: ModalMount) => ReactNode,
) {
  const modal = createModal(kind);
  const service = ctx.get(players);
  const page = ctx.get(navigation);
  let active: Player | undefined;
  const close = () => {
    if (!active || (service.current()?.id === active.id && page.mediaId() === active.mediaId)) return;
    active = undefined;
    modal.dispose();
  };
  ctx.onDispose(service.watch(close));
  ctx.onDispose(page.watch(close));
  ctx.onDispose(modal.dispose);
  ctx.onDispose(
    ctx.get(toolsPanel).add({
      id: kind,
      label,
      zh,
      icon,
      open() {
        const player = service.current();
        if (!player || player.mediaId !== page.mediaId()) return;
        active = player;
        modal.open((mount) => render(player, mount));
      },
    }),
  );
}

function DanmakuDialog({ player, zh, ...mount }: ModalMount & { player: Player; zh: boolean }) {
  const [archive, setArchive] = useState<Awaited<ReturnType<typeof getDanmaku>>>();
  const [error, setError] = useState(false);
  const [tries, setTries] = useState(0);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(80);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return archive?.entries.filter((entry) => entry.text.toLowerCase().includes(query)) ?? [];
  }, [archive, search]);
  useEffect(() => {
    const request = new AbortController();
    async function load() {
      const { cid } = await resolveMedia(player, request.signal);
      if (!cid) throw new Error('Missing video part');
      const data = await getDanmaku(cid, request.signal);
      if (!request.signal.aborted) setArchive(data);
    }
    void load().catch(() => {
      if (!request.signal.aborted) setError(true);
    });
    return () => request.abort();
  }, [player, tries]);

  function save(format: 'xml' | 'json' | 'ass') {
    if (!archive) return;
    const output =
      format === 'xml'
        ? archive.xml
        : format === 'json'
          ? JSON.stringify(archive.entries, null, 2)
          : toAss(archive.entries);
    downloadBlob(new Blob([output], { type: 'text/plain;charset=utf-8' }), player.mediaId + '-danmaku.' + format);
  }
  return (
    <Viewer {...mount} zh={zh} title={zh ? '弹幕列表' : 'Danmaku'} closeIcon={<X size={19} aria-hidden="true" />}>
      {archive ? (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border px-5 py-3">
            <input
              className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
              type="search"
              value={search}
              aria-label={zh ? '搜索弹幕' : 'Search danmaku'}
              placeholder={zh ? '搜索弹幕' : 'Search danmaku'}
              onChange={(e) => {
                setSearch(e.target.value);
                setLimit(80);
              }}
            />
            <span role="status" className="text-xs text-muted-foreground tabular-nums">
              {filtered.length} / {archive.entries.length}
            </span>
          </div>
          <div className="max-h-[52dvh] min-h-0 overflow-auto px-3 py-2">
            {!filtered.length && (
              <p className="py-8 text-center text-muted-foreground">{zh ? '没有匹配的弹幕' : 'No matching comments'}</p>
            )}
            {filtered.slice(0, limit).map((item, index) => (
              <button
                type="button"
                key={index}
                className="flex w-full items-start gap-4 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  player.seek(item.time);
                  mount.close();
                }}
              >
                <span className="shrink-0 text-muted-foreground tabular-nums">{timestamp(item.time)}</span>
                <span className="break-all">{item.text}</span>
              </button>
            ))}
            {filtered.length > limit && (
              <Button variant="ghost" type="button" onClick={() => setLimit(limit + 80)}>
                {zh ? '加载更多' : 'Load more'}
              </Button>
            )}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-5 py-3">
            <span className="mr-auto text-xs text-muted-foreground">
              {zh ? '导出当前弹幕池全部内容' : 'Export the full current comment pool'}
            </span>
            {(['xml', 'json', 'ass'] as const).map((format) => (
              <Button key={format} type="button" variant="outline" onClick={() => save(format)}>
                <Download size={16} aria-hidden="true" />
                {format.toUpperCase()}
              </Button>
            ))}
          </footer>
        </>
      ) : (
        <div className="grid min-h-52 place-content-center justify-items-center gap-3 px-5">
          {error ? (
            <>
              <p role="alert">{zh ? '暂时无法读取本视频弹幕。' : 'Danmaku for this video is unavailable.'}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(false);
                  setTries(tries + 1);
                }}
              >
                {zh ? '重试' : 'Retry'}
              </Button>
            </>
          ) : (
            <p role="status">{zh ? '正在读取弹幕…' : 'Loading danmaku…'}</p>
          )}
        </div>
      )}
    </Viewer>
  );
}

function MediaDialog({
  player,
  zh,
  download,
  ...mount
}: ModalMount & { player: Player; zh: boolean; download: Download }) {
  const [files, setFiles] = useState(() => mediaFiles(player, zh));
  const [pending, setPending] = useState<MediaFile>();
  const [status, setStatus] = useState('');
  async function save(file: MediaFile) {
    setPending(file);
    setStatus('');
    try {
      if (await download(file.url, file.filename)) setStatus(zh ? '下载完成。' : 'Downloaded.');
      else setStatus(zh ? '下载失败，请尝试在新标签页打开。' : 'Download failed. Try opening the file in a new tab.');
    } catch {
      setStatus(zh ? '无法保存此文件。' : 'Could not save this file.');
    } finally {
      setPending(undefined);
    }
  }
  const names = zh
    ? { file: '文件', video: '仅视频', audio: '仅音频' }
    : { file: 'File', video: 'Video only', audio: 'Audio only' };
  return (
    <Viewer
      {...mount}
      zh={zh}
      title={zh ? '音视频下载' : 'Media downloads'}
      closeIcon={<X size={19} aria-hidden="true" />}
    >
      <div className="min-h-0 overflow-auto px-5 py-4">
        <p className="mb-3 text-xs text-muted-foreground">
          {zh
            ? '仅列出本页公开提供的当前播放文件。DASH 音轨与画面需要分别下载，脚本不会自动合并。'
            : 'Only public files offered by this page are shown. DASH video and audio are separate downloads.'}
        </p>
        {files.length ? (
          files.map((file) => (
            <div key={file.filename} className="flex flex-wrap items-center gap-3 border-t border-border py-3">
              <span className="mr-auto min-w-0 break-all">
                {names[file.type]} · {file.label}
              </span>
              <a
                className="text-xs underline underline-offset-4"
                href={file.url.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {zh ? '新标签页打开' : 'Open in new tab'}
              </a>
              <Button type="button" variant="outline" disabled={Boolean(pending)} onClick={() => void save(file)}>
                <Download size={15} aria-hidden="true" />
                {pending === file ? (zh ? '正在保存…' : 'Saving…') : zh ? '下载' : 'Download'}
              </Button>
            </div>
          ))
        ) : (
          <p className="py-8 text-center" role="status">
            {zh
              ? '没有可下载的直链。暂不支持番剧、受保护或加密的媒体。'
              : 'No direct files available. Series, protected and encrypted media are unsupported.'}
          </p>
        )}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border px-5 py-3">
        <span className="mr-auto text-xs text-muted-foreground" role="status">
          {status}
        </span>
        <Button
          type="button"
          variant="ghost"
          disabled={Boolean(pending)}
          onClick={() => {
            setFiles(mediaFiles(player, zh));
            setStatus('');
          }}
        >
          {zh ? '刷新列表' : 'Refresh list'}
        </Button>
      </footer>
    </Viewer>
  );
}

const bullets = enhancement({
  id: 'bilibili-danmaku-export',
  icon: 'archive',
  localized: true,
  label: 'Search and export danmaku',
  description: 'Browse the current comment pool, jump to a timestamp or save XML, JSON and ASS files.',
  zh: {
    label: '搜索与下载弹幕',
    description: '浏览本分 P 当前弹幕池，搜索弹幕并跳转到时间点，可导出 XML、JSON 和 ASS。',
  },
  group: 'danmaku',
  hosts: [main],
  permissions: ['player.control', 'network.bilibili', 'downloads'],
  requires: [players, navigation, toolsPanel],
  activate(ctx, _o, zh) {
    attachTool(
      ctx,
      'danmaku',
      'Search and export danmaku',
      '搜索与下载弹幕',
      <MessageSquareText size={17} aria-hidden="true" />,
      (player, mount) => <DanmakuDialog {...mount} player={player} zh={zh} />,
    );
  },
});

const media = enhancement({
  id: 'bilibili-media-download',
  icon: 'download',
  localized: true,
  label: 'Media downloads',
  description: 'Save public files offered by the current video. DASH audio and video are saved separately.',
  zh: { label: '音视频下载', description: '保存当前页面已提供的公开音视频文件。DASH 音轨与画面分开保存。' },
  group: 'tools',
  hosts: [main],
  permissions: ['page.read', 'downloads'],
  requires: [players, navigation, toolsPanel, managedDownload],
  activate(ctx, _o, zh) {
    const download = ctx.get(managedDownload);
    attachTool(
      ctx,
      'media-download',
      'Media downloads',
      '音视频下载',
      <FileDown size={17} aria-hidden="true" />,
      (player, mount) => <MediaDialog {...mount} player={player} zh={zh} download={download} />,
    );
  },
});

export const downloadFeatures = [bullets, media];
