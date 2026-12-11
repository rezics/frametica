import { managedDownload, players, thumbnails } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Dialog, DialogTitle, LightboxContent } from '@frametica/ui/dialog';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Download, ExternalLink, Image, Link, X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { downloadBlob } from '../shared/download';

const controlStyle = 'pointer-events-auto rounded-full border-white/20 bg-black/50 text-white hover:bg-white/20';

export const thumbnailTool = definePlugin({
  id: 'thumbnail-tool',
  requires: [players, thumbnails, managedDownload, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const covers = ctx.get(thumbnails);
    const download = ctx.get(managedDownload);
    const lightbox = createModal('cover');
    const snapshot = () => {
      const player = service.current();
      return player && covers.current(player.id)?.href;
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
      const url = useSyncExternalStore(subscribe, snapshot);
      const [imageError, setImageError] = useState(false);
      const [status, setStatus] = useState('');
      const [downloading, setDownloading] = useState(false);
      async function copyLink() {
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          setStatus('Link copied.');
        } catch {
          setStatus('Could not copy the link.');
        }
      }
      async function save() {
        if (!url || downloading) return;
        const player = service.current();
        const suffix = player && /^[\w-]+$/.test(player.mediaId) ? `-${player.mediaId}` : '';
        const filename = `cover${suffix}.jpg`;
        setDownloading(true);
        setStatus('');
        try {
          if (!(await download(new URL(url), filename))) {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Could not retrieve the cover.');
            downloadBlob(await response.blob(), filename);
          }
          setStatus('Cover downloaded.');
        } catch {
          setStatus('Could not download the cover.');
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
            <DialogTitle className="sr-only">Video cover</DialogTitle>
            <div className="absolute inset-0 grid place-items-center px-4 py-[64px] sm:px-12">
              {url && !imageError ? (
                <img
                  className="pointer-events-auto max-h-[calc(100dvh-128px)] max-w-full rounded-sm object-contain"
                  src={url}
                  alt="Video cover"
                  onError={() => setImageError(true)}
                />
              ) : (
                <p className="text-sm text-white/80">
                  {imageError ? 'The cover could not be displayed.' : 'Waiting for the video cover…'}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={`absolute top-5 right-5 ${controlStyle}`}
              aria-label="Close video cover"
              onClick={close}
            >
              <X size={21} aria-hidden="true" />
            </Button>
            <div className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-2.5">
              <div className="flex gap-2" role="group" aria-label="Cover actions">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className={controlStyle}
                  disabled={!url}
                  aria-label="Copy cover link"
                  title="Copy cover link"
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
                  aria-label="Open original image"
                  title="Open original image"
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
                  aria-label="Download cover"
                  title="Download cover"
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
        icon: <Image size={17} aria-hidden="true" />,
        open() {
          activeMedia = service.current()?.mediaId;
          if (activeMedia) lightbox.open((mount) => <Cover {...mount} />);
        },
      }),
    );
  },
});
