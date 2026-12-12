import { managedDownload } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileArchive, Link2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { feeds, main } from '../bilibili-enhancements/feature';
import { defineFeature, stylesheet, toggle } from '../sdk';
import { downloadBlob } from '../shared/download';
import { fileArchive } from '../shared/png-archive';
import { attachedImages, filename, postKey, publicAlbum, readImage, unique } from './images';
import type { Picture } from './images';
import { observeCards } from './observe';

interface GalleryProps extends ModalMount {
  initial: Picture[];
  id?: string;
  zh: boolean;
  lookup: boolean;
  download: (url: URL, filename: string) => Promise<boolean>;
}

function Gallery({ initial, id, zh, lookup, download, ...mount }: GalleryProps) {
  const [items, setItems] = useState(initial);
  const [index, setIndex] = useState(0);
  const [omitted, setOmitted] = useState(new Set<string>());
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const task = useRef<AbortController | undefined>(undefined);
  const strip = useRef<HTMLDivElement>(null);
  const current = items[index]!;
  const selected = items.filter((item) => !omitted.has(item.url.pathname));
  const base = 'bilibili-' + (id ?? 'images');
  const label = zh ? '动态与专栏图片' : 'Post and article images';

  useEffect(
    () => () => {
      task.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.stopPropagation();
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      setIndex((value) => Math.min(items.length - 1, Math.max(0, value + step)));
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [items.length]);
  useEffect(() => {
    strip.current?.children.item(index)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  async function run(action: (signal: AbortSignal) => Promise<void>, failed: string) {
    if (task.current) return;
    const scope = new AbortController();
    task.current = scope;
    setBusy(true);
    setStatus('');
    try {
      await action(scope.signal);
    } catch {
      if (!scope.signal.aborted) setStatus(failed);
    } finally {
      if (!scope.signal.aborted) {
        setBusy(false);
        task.current = undefined;
      }
    }
  }
  function load() {
    if (!id) return;
    void run(
      async (signal) => {
        setStatus(zh ? '正在读取动态…' : 'Reading post…');
        const album = await publicAlbum(id, signal);
        if (!album.length) throw new Error('No public album available.');
        if (signal.aborted) return;
        const combined = unique([...items, ...album]);
        setItems(combined);
        setLoaded(true);
        const count = combined.length - items.length;
        setStatus(zh ? '补充了 ' + count + ' 张原图。' : count + ' more images found.');
      },
      zh ? '暂时无法补全，仍可导出页面上的图片。' : 'Full album unavailable. Visible images are still available.',
    );
  }
  function saveOne() {
    void run(
      async (signal) => {
        const name = filename(base, current, index);
        const saved = await download(current.url, name);
        if (!saved && !signal.aborted) {
          const blob = await readImage(current, signal);
          if (!signal.aborted) downloadBlob(blob, name);
        }
        if (!signal.aborted) setStatus(zh ? '已提交保存。' : 'Download started.');
      },
      zh ? '无法保存，请打开原图后手动下载。' : 'Open the original image to save it manually.',
    );
  }
  function saveArchive() {
    void run(
      async (signal) => {
        const files: { filename: string; blob: Blob }[] = [];
        let total = 0;
        // Keep at most one request in flight and preserve the original, unconverted image data.
        for (const [i, image] of items.entries()) {
          if (omitted.has(image.url.pathname)) continue;
          setStatus((zh ? '读取原图 ' : 'Reading image ') + (files.length + 1) + ' / ' + selected.length);
          const blob = await readImage(image, signal);
          if (signal.aborted) return;
          total += blob.size;
          if (total > 256 * 1024 * 1024) {
            setStatus(zh ? '所选图片超过 256 MiB，请分批保存。' : 'Over 256 MiB. Save a smaller selection.');
            return;
          }
          files.push({ filename: filename(base, image, i), blob });
        }
        const archive = await fileArchive(files);
        if (signal.aborted) return;
        downloadBlob(archive, base + '.zip');
        setStatus(zh ? '已导出 ' + files.length + ' 张原图。' : files.length + ' images exported.');
      },
      zh
        ? '无法读取部分原图，未生成 ZIP。请单张保存或导出链接。'
        : 'Some originals are unavailable. Save individually or export links.',
    );
  }
  function saveLinks() {
    downloadBlob(
      new Blob([selected.map((image) => image.url.href).join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }),
      base + '.txt',
    );
  }
  return (
    <Viewer {...mount} zh={zh} title={label} closeIcon={<X size={19} aria-hidden="true" />}>
      <div className="min-h-0 overflow-y-auto">
        <div className="relative flex h-[45dvh] min-h-32 items-center justify-center bg-muted/50">
          <img
            src={current.url.href}
            className="h-full w-full object-contain"
            alt={(zh ? '原图 ' : 'Image ') + (index + 1)}
          />
          <Button
            type="button"
            size="icon"
            variant="overlay"
            className="absolute left-3 rounded-full shadow-sm"
            aria-label={zh ? '上一张' : 'Previous image'}
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="overlay"
            className="absolute right-3 rounded-full shadow-sm"
            aria-label={zh ? '下一张' : 'Next image'}
            disabled={index === items.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </Button>
          <span className="absolute right-3 bottom-3 rounded-full bg-black/65 px-3 py-1 text-xs text-white tabular-nums">
            {index + 1} / {items.length}
          </span>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto px-5 py-3" ref={strip}>
          {items.map((image, i) => (
            <div key={image.url.pathname} className="relative shrink-0">
              <button
                type="button"
                aria-label={(zh ? '预览第 ' : 'Preview image ') + (i + 1) + (zh ? ' 张' : '')}
                aria-pressed={i === index}
                className="size-16 overflow-hidden rounded-lg bg-muted outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-ring"
                onClick={() => setIndex(i)}
              >
                <img loading="lazy" src={image.preview} className="size-full object-cover" alt="" />
              </button>
              <input
                type="checkbox"
                disabled={busy}
                className="absolute right-1 bottom-1 size-4 cursor-pointer accent-primary"
                aria-label={(zh ? '选择第 ' : 'Select image ') + (i + 1) + (zh ? ' 张' : '')}
                checked={!omitted.has(image.url.pathname)}
                onChange={(e) => {
                  const next = new Set(omitted);
                  if (e.target.checked) next.delete(image.url.pathname);
                  else next.add(image.url.pathname);
                  setOmitted(next);
                }}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-2">
          <label className="mr-auto inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              disabled={busy}
              checked={selected.length === items.length}
              onChange={(e) => setOmitted(new Set(e.target.checked ? [] : items.map((item) => item.url.pathname)))}
            />
            {zh ? '全选' : 'Select all'} ({selected.length}/{items.length})
          </label>
          {lookup && id && /^\d+$/.test(id) && !loaded && (
            <Button type="button" variant="ghost" disabled={busy} onClick={load}>
              {zh ? '补全动态原图' : 'Find missing images'}
            </Button>
          )}
          <a
            href={current.url.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 px-1 text-sm text-foreground underline-offset-4 hover:underline"
          >
            <ExternalLink size={15} aria-hidden="true" />
            {zh ? '打开原图' : 'Open original'}
          </a>
        </div>
        <footer className="flex flex-wrap items-center gap-2 px-5 pb-4">
          <p role="status" className="mr-auto max-w-72 text-xs text-muted-foreground">
            {status}
          </p>
          <Button type="button" variant="outline" disabled={busy} onClick={saveOne}>
            <Download size={16} aria-hidden="true" />
            {zh ? '保存当前图片' : 'Save current'}
          </Button>
          <Button type="button" variant="outline" disabled={busy || !selected.length} onClick={saveLinks}>
            <Link2 size={16} aria-hidden="true" />
            {zh ? '导出链接' : 'Export links'}
          </Button>
          <Button type="button" disabled={busy || !selected.length} onClick={saveArchive}>
            <FileArchive size={16} aria-hidden="true" />
            {zh ? '导出所选 ZIP' : 'Export ZIP'}
          </Button>
        </footer>
      </div>
    </Viewer>
  );
}

const cards =
  '.bili-dyn-list__item,.bili-dyn-item,.bili-opus-view,.opus-detail,.opus-module-content,.article-holder,#article-content,.article-content';
const marker = 'data-frametica-album';
export const postImages = defineFeature({
  id: 'bilibili-post-images',
  icon: 'images',
  label: 'Post and article gallery',
  description: 'Preview a post or article’s images. Save selected originals as a ZIP or export their links.',
  zh: {
    label: '动态与专栏图集',
    description: '预览动态、专栏的图片，勾选后导出原图 ZIP 或链接清单。可手动补全动态中未显示的图片。',
  },
  group: 'feeds',
  hosts: [main, ...feeds],
  permissions: ['page.read', 'page.modify', 'page.style', 'network.bilibili', 'downloads'],
  requires: [managedDownload],
  localized: true,
  settings: {
    single: toggle('Show the gallery for single images', '单图也显示图集入口', false),
    lookup: toggle('Offer to check the public post for missing images', '提供“补全动态原图”按钮（仅点击后请求）'),
  },
  activate(ctx, o, zh) {
    const modal = createModal('post-images');
    const download = ctx.get(managedDownload);
    const signal = ctx.signal;
    stylesheet(
      signal,
      '[data-frametica-album]{display:inline-flex;align-items:center;gap:5px;border:0;border-radius:6px;background:transparent;color:var(--text2,#61666d);font:500 13px/1.5 system-ui,sans-serif;padding:5px 9px;cursor:pointer}' +
        '[data-frametica-album]:is(:hover,:focus-visible){background:rgb(0 174 236 / .1);color:var(--brand_blue,#00aeec)}',
    );
    const owners = new WeakMap<HTMLElement, HTMLElement>();
    observeCards(
      signal,
      cards,
      ['src', 'data-src', 'srcset', 'data-original', 'data-did', 'data-dynamic-id'],
      (card) => {
        if (card.parentElement?.closest(cards)) return;
        const existing = card.querySelector<HTMLButtonElement>('[' + marker + ']');
        const count = attachedImages(card).length;
        if (count < (o.single ? 1 : 2)) {
          existing?.remove();
          return;
        }
        const control = existing ?? document.createElement('button');
        owners.set(control, card);
        const text = (zh ? '查看图集' : 'View images') + ' (' + count + ')';
        if (control.textContent !== text) control.textContent = text;
        if (!existing) {
          control.setAttribute(marker, '');
          control.type = 'button';
          const actions = card.querySelector(
            '.bili-dyn-item__footer,.bili-dyn-item__action,.bili-dyn-actions,.opus-module-author,.article-info',
          );
          if (actions) actions.append(control);
          else card.prepend(control);
        }
      },
    );
    document.addEventListener(
      'click',
      (event) => {
        if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || !(event.target instanceof HTMLElement))
          return;
        const scope = owners.get(event.target);
        if (!scope || !scope.isConnected) return;
        const pictures = attachedImages(scope);
        if (!pictures.length) return;
        event.preventDefault();
        event.stopPropagation();
        modal.open((mount) => (
          <Gallery {...mount} id={postKey(scope)} initial={pictures} download={download} lookup={o.lookup} zh={zh} />
        ));
      },
      { signal, capture: true },
    );
    ctx.onDispose(modal.dispose);
    ctx.onDispose(() => document.querySelectorAll('[' + marker + ']').forEach((node) => node.remove()));
  },
});
