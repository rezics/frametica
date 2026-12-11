import { frameGallery, players } from '@frametica/contracts';
import type { CapturedFrame } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { createUiSurface } from '@frametica/ui/surface';
import { Camera, Clock3, Copy, Download, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { observeDocument, onNextFrame } from '../shared/dom';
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

function Preview({ frame }: { frame: CapturedFrame }) {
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
      className="aspect-video w-full rounded-lg bg-muted object-contain"
      alt={`Screenshot at ${timeLabel(frame.time)}`}
    />
  );
}

export const frameGalleryView = definePlugin({
  id: 'frame-gallery-view',
  requires: [frameGallery, players],
  activate(ctx) {
    const gallery = ctx.get(frameGallery);
    const service = ctx.get(players);
    const activeSource = () => {
      const player = service.current();
      return player ? `${player.id}\n${player.mediaId}` : '';
    };
    let surface: ReturnType<typeof createUiSurface> | undefined;
    let host: HTMLElement | undefined;

    function Gallery() {
      const frames = useSyncExternalStore(gallery.watch, gallery.frames);
      useSyncExternalStore(service.watch, activeSource);
      const [collapsedThrough, setCollapsedThrough] = useState(0);
      const [busy, setBusy] = useState(false);
      const [status, setStatus] = useState('');
      const latest = frames[0];
      if (!latest) return null;

      async function copy(frame: CapturedFrame) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': frame.blob })]);
          setStatus('Screenshot copied.');
        } catch {
          setStatus('Could not copy the screenshot.');
        }
      }

      async function saveAll() {
        if (busy) return;
        setBusy(true);
        setStatus('');
        try {
          downloadBlob(await pngArchive(frames), 'frametica-screenshots.zip');
          setStatus('Screenshots saved.');
        } catch (error) {
          setStatus(error instanceof Error ? error.message : 'Could not save screenshots.');
        } finally {
          setBusy(false);
        }
      }

      if (collapsedThrough >= latest.id) {
        return (
          <Button type="button" variant="outline" onClick={() => setCollapsedThrough(0)} aria-label="Show screenshots">
            <Camera size={17} aria-hidden="true" />
            {frames.length}
          </Button>
        );
      }

      return (
        <section
          aria-label="Screenshots"
          className="flex max-h-[calc(100dvh-32px)] w-[min(356px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-border bg-background text-sm shadow-surface"
        >
          <header className="flex shrink-0 items-center gap-2 border-b border-border px-3.5 py-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
              <Camera size={17} aria-hidden="true" />
            </span>
            <h2 className="flex-1 font-semibold">Screenshots</h2>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Collapse screenshots"
              title="Collapse screenshots"
              onClick={() => setCollapsedThrough(latest.id)}
            >
              <X size={17} aria-hidden="true" />
            </Button>
          </header>
          <ol className="min-h-0 space-y-2 overflow-auto overscroll-contain bg-muted p-2.5">
            {frames.map((frame) => (
              <li key={frame.id} className="rounded-xl border border-border bg-background p-2">
                <Preview frame={frame} />
                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    title={gallery.canJump(frame) ? 'Jump to this frame' : 'This video is no longer active'}
                    disabled={!gallery.canJump(frame)}
                    onClick={() => gallery.jump(frame)}
                    aria-label={`Jump to ${timeLabel(frame.time)}`}
                  >
                    <Clock3 size={14} aria-hidden="true" />
                    <time className="tabular-nums">{timeLabel(frame.time)}</time>
                  </Button>
                  <div className="flex items-center gap-0.5" aria-label="Screenshot actions" role="group">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Save screenshot"
                      title="Save screenshot"
                      onClick={() => downloadBlob(frame.blob, frame.filename)}
                    >
                      <Download size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Copy screenshot"
                      title="Copy screenshot"
                      onClick={() => {
                        void copy(frame);
                      }}
                    >
                      <Copy size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove screenshot"
                      title="Remove screenshot"
                      onClick={() => gallery.remove(frame.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <footer className="shrink-0 border-t border-border p-2.5">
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
                {busy ? 'Saving…' : 'Save all'}
              </Button>
              <Button type="button" className="flex-1" variant="outline" onClick={gallery.clear}>
                <Trash2 size={16} aria-hidden="true" />
                Discard all
              </Button>
            </div>
            <p role="status" className="mt-1.5 text-xs text-muted-foreground empty:sr-only">
              {status}
            </p>
          </footer>
        </section>
      );
    }

    function remove() {
      surface?.dispose();
      surface = undefined;
      host = undefined;
    }
    function refresh() {
      if (!gallery.frames().length) {
        remove();
        return;
      }
      const fullscreen = document.fullscreenElement ?? document.querySelector('[data-frametica-web-fullscreen]');
      const parent = fullscreen ?? document.body;
      if (host) {
        if (host.parentElement !== parent) parent.append(host);
        return;
      }
      host = document.createElement('div');
      host.dataset.frameticaFrameGallery = '';
      parent.append(host);
      surface = createUiSurface(host);
      surface.render(<Gallery />);
    }

    const schedule = onNextFrame(refresh, ctx.signal);
    ctx.onDispose(gallery.watch(schedule));
    ctx.onDispose(remove);
    observeDocument(schedule, ctx.signal, ['data-frametica-web-fullscreen']);
    document.addEventListener('fullscreenchange', schedule, { signal: ctx.signal });
  },
});
