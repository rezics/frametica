import { managedDownload, players, preferences, thumbnails } from '@frametica/contracts';
import type { ThumbnailState } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Dialog, DialogTitle, LightboxContent } from '@frametica/ui/dialog';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Download, ExternalLink, Image, Link, LoaderCircle, X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { downloadBlob } from '../shared/download';
import { ZoomImage } from './zoom-image';

const controlStyle = 'pointer-events-auto rounded-full border-white/20 bg-black/50 text-white hover:bg-white/20';
const noPlayer: ThumbnailState = { status: 'idle' };

export const thumbnailTool = definePlugin({
  id: 'thumbnail-tool',
  requires: [preferences, players, thumbnails, managedDownload, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const covers = ctx.get(thumbnails);
    const download = ctx.get(managedDownload);
    const lightbox = createModal('cover');
    const snapshot = () => {
      const player = service.current();
      return player ? covers.state(player.id) : noPlayer;
    };
    const subscribe = (refresh: () => void) => {
      const stopPlayer = service.watch(refresh);
      const stopCover = covers.watch(refresh);
      return () => {
        stopPlayer();
        stopCover();
      };
    };
    let activeMedia: string | undefined;
    ctx.onDispose(
      service.watch(() => {
        if (service.current()?.mediaId === activeMedia) return;
        activeMedia = undefined;
        lightbox.dispose();
      }),
    );
    ctx.onDispose(lightbox.dispose);

    function Cover({ portal, close }: ModalMount) {
      const zh = useSyncExternalStore(settings.watch, settings.get).appearance.language === 'zh';
      const cover = useSyncExternalStore(subscribe, snapshot);
      const url = cover.status === 'ready' ? cover.url.href : undefined;
      const [decoded, setDecoded] = useState<string>();
      const [failed, setFailed] = useState<string>();
      const unavailable = cover.status === 'unavailable' || cover.status === 'idle' || (!!url && failed === url);
      const pending = !unavailable && (!url || decoded !== url);
      const [status, setStatus] = useState('');
      const [downloading, setDownloading] = useState(false);
      async function copyLink() {
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          setStatus(zh ? '已复制封面链接。' : 'Link copied.');
        } catch {
          setStatus(zh ? '无法复制封面链接。' : 'Could not copy the link.');
        }
      }
      async function save() {
        if (!url || downloading) return;
        const player = service.current();
        const suffix = player && /^[\w-]+$/.test(player.mediaId) ? `-${player.mediaId}` : '';
        const extension = new URL(url).pathname.match(/\.(jpe?g|png|webp|avif)$/i)?.[1] ?? 'jpg';
        const filename = `cover${suffix}.${extension}`;
        setDownloading(true);
        setStatus('');
        try {
          if (!(await download(new URL(url), filename))) {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Could not retrieve the cover.');
            downloadBlob(await response.blob(), filename);
          }
          setStatus(zh ? '已下载封面。' : 'Cover downloaded.');
        } catch {
          setStatus(zh ? '无法下载封面，请尝试打开原图。' : 'Could not download the cover.');
        } finally {
          setDownloading(false);
        }
      }
      return (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) close();
          }}
        >
          <LightboxContent portal={portal}>
            <DialogTitle className="sr-only">{zh ? '视频封面' : 'Video cover'}</DialogTitle>
            {url && !unavailable && (
              <ZoomImage
                key={url}
                alt={zh ? '视频封面' : 'Video cover'}
                url={url}
                pending={pending}
                loaded={() => setDecoded(url)}
                failed={() => setFailed(url)}
              />
            )}
            {(pending || unavailable) && (
              <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 text-sm text-white">
                {pending ? (
                  <p role="status" className="flex items-center gap-2.5">
                    <LoaderCircle className="animate-spin motion-reduce:animate-none" size={22} aria-hidden="true" />
                    {zh ? '正在加载封面…' : 'Loading cover…'}
                  </p>
                ) : (
                  <>
                    <p role="alert">{zh ? '暂时无法查看视频封面。' : 'The video cover is unavailable.'}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      className={controlStyle}
                      onClick={() => {
                        const player = service.current();
                        if (player) {
                          setFailed(undefined);
                          setDecoded(undefined);
                          covers.retry(player.id);
                        }
                      }}
                    >
                      {zh ? '重试' : 'Retry'}
                    </Button>
                  </>
                )}
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`absolute top-5 right-5 ${controlStyle}`}
              aria-label={zh ? '关闭视频封面' : 'Close video cover'}
              onClick={close}
            >
              <X size={21} aria-hidden="true" />
            </Button>
            <div className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-2.5">
              <div className="flex gap-2" role="group" aria-label={zh ? '封面操作' : 'Cover actions'}>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className={controlStyle}
                  disabled={!url}
                  aria-label={zh ? '复制封面链接' : 'Copy cover link'}
                  title={zh ? '复制封面链接' : 'Copy cover link'}
                  onClick={() => {
                    void copyLink();
                  }}
                >
                  <Link size={19} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className={controlStyle}
                  disabled={!url}
                  aria-label={zh ? '打开原图' : 'Open original image'}
                  title={zh ? '打开原图' : 'Open original image'}
                  onClick={() => {
                    if (url) window.open(url, '_blank', 'noopener,noreferrer');
                  }}
                >
                  <ExternalLink size={19} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className={controlStyle}
                  disabled={!url || downloading}
                  aria-label={zh ? '下载封面' : 'Download cover'}
                  title={zh ? '下载封面' : 'Download cover'}
                  onClick={() => {
                    void save();
                  }}
                >
                  <Download size={19} aria-hidden="true" />
                </Button>
              </div>
              <p role="status" className="text-xs text-white/90 empty:sr-only">
                {status}
              </p>
            </div>
          </LightboxContent>
        </Dialog>
      );
    }
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'thumbnail',
        label: 'View cover',
        zh: '查看封面',
        icon: <Image size={17} aria-hidden="true" />,
        open() {
          activeMedia = service.current()?.mediaId;
          if (activeMedia) lightbox.open((mount) => <Cover {...mount} />);
        },
      }),
    );
  },
});
