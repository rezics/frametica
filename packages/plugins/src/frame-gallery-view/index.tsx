import { frameGallery, players, preferences } from '@frametica/contracts';
import type { CapturedFrame } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { createUiSurface } from '@frametica/ui/surface';
import { Camera, Copy, Download, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isNativeFullscreen, observeDocument, onNextFrame } from '../shared/dom';
import { downloadBlob } from '../shared/download';
import { pngArchive } from '../shared/png-archive';

function timeLabel(time: number) {
  const fraction = Math.floor(time * 100);
  const seconds = Math.floor(fraction / 100);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const unit = (value: number) => String(value).padStart(2, '0');
  const ending = `${unit(seconds % 60)}.${unit(fraction % 100)}`;
  return hours > 0 ? `${hours}:${unit(minutes)}:${ending}` : `${minutes}:${ending}`;
}

function Preview({ frame, zh }: { frame: CapturedFrame; zh: boolean }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const preview = image.current;
    if (!preview) return;
    const url = URL.createObjectURL(frame.blob);
    preview.src = url;
    return () => URL.revokeObjectURL(url);
  }, [frame.blob]);
  return (
    <img
      ref={image}
      className="aspect-video w-full rounded-lg object-contain"
      alt={`${zh ? '截图' : 'Screenshot at'} ${timeLabel(frame.time)}`}
    />
  );
}

export const frameGalleryView = definePlugin({
  id: 'frame-gallery-view',
  requires: [preferences, frameGallery, players],
  activate(ctx) {
    const gallery = ctx.get(frameGallery);
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const activeSource = () => {
      const player = service.current();
      return player ? `${player.id}\n${player.mediaId}` : '';
    };
    let mounted: { host: HTMLElement; surface: ReturnType<typeof createUiSurface> } | undefined;

    function Gallery({ visible }: { visible: boolean }) {
      const zh = useSyncExternalStore(settings.watch, settings.get).appearance.language === 'zh';
      const frames = useSyncExternalStore(gallery.watch, gallery.frames);
      useSyncExternalStore(service.watch, activeSource);
      const [collapsedThrough, setCollapsedThrough] = useState(0);
      const [busy, setBusy] = useState(false);
      const [status, setStatus] = useState('');
      const latest = frames[0];
      if (!latest || !visible) return null;

      async function copy(frame: CapturedFrame) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': frame.blob })]);
          setStatus(zh ? '已复制截图。' : 'Screenshot copied.');
        } catch {
          setStatus(zh ? '无法复制截图。' : 'Could not copy the screenshot.');
        }
      }

      async function saveAll() {
        if (busy) return;
        setBusy(true);
        setStatus('');
        try {
          downloadBlob(await pngArchive(frames), 'frametica-screenshots.zip');
          setStatus(zh ? '已保存全部截图。' : 'Screenshots saved.');
        } catch (error) {
          setStatus(
            zh
              ? '无法保存全部截图，请尝试分批保存。'
              : error instanceof Error
                ? error.message
                : 'Could not save screenshots.',
          );
        } finally {
          setBusy(false);
        }
      }

      if (collapsedThrough >= latest.id) {
        return (
          <Button
            type="button"
            variant="outline"
            onClick={() => setCollapsedThrough(0)}
            aria-label={zh ? '展开截图列表' : 'Show screenshots'}
          >
            <Camera size={19} aria-hidden="true" />
            {frames.length}
          </Button>
        );
      }

      return (
        <section
          aria-label={zh ? '截图列表' : 'Screenshots'}
          className="flex max-h-[calc(100dvh-32px)] w-[min(300px,calc(100vw-32px))] flex-col text-sm"
        >
          <header className="mb-1 flex shrink-0 justify-end">
            <Button
              type="button"
              size="icon-sm"
              variant="overlay"
              aria-label={zh ? '收起截图列表' : 'Collapse screenshots'}
              tooltip={false}
              onClick={() => setCollapsedThrough(latest.id)}
            >
              <X size={19} aria-hidden="true" />
            </Button>
          </header>
          <ol className="min-h-0 space-y-1.5 overflow-auto overscroll-contain">
            {frames.map((frame) => (
              <li key={frame.id} className="group/frame relative overflow-hidden rounded-lg">
                <Preview frame={frame} zh={zh} />
                <div className="fm-frame-overlay pointer-events-none absolute inset-0 bg-black/30 opacity-0 transition-opacity group-focus-within/frame:opacity-100 group-hover/frame:opacity-100 motion-reduce:transition-none">
                  <Button
                    type="button"
                    size="sm"
                    variant="overlay"
                    className="fm-frame-action absolute bottom-1.5 left-1.5 h-6 px-2 group-focus-within/frame:pointer-events-auto group-hover/frame:pointer-events-auto"
                    disabled={!gallery.canJump(frame)}
                    onClick={() => gallery.jump(frame)}
                    aria-label={`${zh ? '跳转至' : 'Jump to'} ${timeLabel(frame.time)}`}
                  >
                    <time className="tabular-nums">{timeLabel(frame.time)}</time>
                  </Button>
                  <div
                    className="fm-frame-action absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 group-focus-within/frame:pointer-events-auto group-hover/frame:pointer-events-auto"
                    aria-label={zh ? '截图操作' : 'Screenshot actions'}
                    role="group"
                  >
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="overlay"
                      aria-label={zh ? '保存截图' : 'Save screenshot'}
                      tooltip={false}
                      onClick={() => downloadBlob(frame.blob, frame.filename)}
                    >
                      <Download size={19} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="overlay"
                      aria-label={zh ? '复制截图' : 'Copy screenshot'}
                      tooltip={false}
                      onClick={() => {
                        void copy(frame);
                      }}
                    >
                      <Copy size={19} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="overlay"
                      aria-label={zh ? '移除截图' : 'Remove screenshot'}
                      tooltip={false}
                      onClick={() => gallery.remove(frame.id)}
                    >
                      <Trash2 size={19} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <footer className="mt-1.5 shrink-0">
            <div className="flex gap-2">
              <Button
                type="button"
                className="flex-1"
                disabled={busy}
                onClick={() => {
                  void saveAll();
                }}
              >
                <Download size={16} aria-hidden="true" />
                {busy ? (zh ? '保存中…' : 'Saving…') : zh ? '全部保存' : 'Save all'}
              </Button>
              <Button type="button" className="flex-1" variant="outline" onClick={gallery.clear}>
                <Trash2 size={16} aria-hidden="true" />
                {zh ? '清空截图' : 'Discard all'}
              </Button>
            </div>
            <p
              role="status"
              className="mt-1.5 rounded-md bg-background px-2 py-1 text-xs text-muted-foreground empty:sr-only"
            >
              {status}
            </p>
          </footer>
        </section>
      );
    }

    function remove() {
      mounted?.surface.dispose();
      mounted = undefined;
    }
    function refresh() {
      if (!gallery.frames().length) {
        remove();
        return;
      }
      const root = service.current()?.root;
      if (isNativeFullscreen(root) || root?.hasAttribute('data-frametica-web-fullscreen')) {
        if (mounted?.host.isConnected) {
          mounted.host.remove();
          mounted.surface.render(<Gallery visible={false} />);
        }
        return;
      }
      if (mounted?.host.isConnected) return;
      if (!mounted) {
        const host = document.createElement('div');
        host.dataset.frameticaFrameGallery = '';
        mounted = { host, surface: createUiSurface(host) };
      }
      document.body.append(mounted.host);
      mounted.surface.render(<Gallery visible />);
    }

    const schedule = onNextFrame(refresh, ctx.signal);
    ctx.onDispose(gallery.watch(schedule));
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(remove);
    observeDocument(schedule, ctx.signal, ['class', 'fullscreen', 'data-frametica-web-fullscreen']);
    document.addEventListener('fullscreenchange', schedule, { signal: ctx.signal });
  },
});
