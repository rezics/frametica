import { navigation, players, preferences, thumbnails } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Clipboard, Download, ImagePlus, LoaderCircle, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { downloadBlob } from '../download';
import { renderShareCard } from './image';
import type { ShareCardBrand, ShareCardDetails } from './image';

type Card = { blob: Blob; url: string; title: string };

export function createShareCard(
  site: string,
  brand: ShareCardBrand,
  readDetails: (player: Player) => ShareCardDetails | undefined,
) {
  return definePlugin({
    id: `${site}-share-card`,
    requires: [navigation, players, thumbnails, toolsPanel, preferences],
    activate(ctx) {
      const page = ctx.get(navigation);
      const service = ctx.get(players);
      const settings = ctx.get(preferences);
      const covers = ctx.get(thumbnails);
      const watchCover = (refresh: () => void) => covers.watch(refresh);
      const modal = createModal('share-card');
      let activePlayer: Player | undefined;
      function closeOnVideoChange() {
        if (!activePlayer || (page.mediaId() === activePlayer.mediaId && service.current()?.id === activePlayer.id))
          return;
        activePlayer = undefined;
        modal.dispose();
      }
      ctx.onDispose(page.watch(closeOnVideoChange));
      ctx.onDispose(service.watch(closeOnVideoChange));
      ctx.onDispose(modal.dispose);

      function ShareCard({ player, ...mount }: ModalMount & { player: Player }) {
        const cover = useSyncExternalStore(watchCover, () => covers.state(player.id));
        const chinese = useSyncExternalStore(settings.watch, settings.get).appearance.language === 'zh';
        const [card, setCard] = useState<Card>();
        const [error, setError] = useState('');
        const [status, setStatus] = useState('');

        useEffect(() => {
          if (cover.status !== 'ready') return;
          const details = readDetails(player);
          if (!details) {
            setError(chinese ? '未找到视频信息。' : 'The video details are unavailable.');
            return;
          }
          const request = new AbortController();
          let url: string | undefined;
          void renderShareCard(cover.url, details, brand, request.signal).then(
            (blob) => {
              if (request.signal.aborted) return;
              url = URL.createObjectURL(blob);
              setCard({ blob, url, title: details.title });
            },
            () => {
              if (request.signal.aborted) return;
              setError(chinese ? '分享卡片生成失败。' : 'Could not generate the share card.');
              request.abort();
            },
          );
          return () => {
            request.abort();
            if (url) URL.revokeObjectURL(url);
          };
        }, [cover, player, chinese]);

        async function copy() {
          if (!card) return;
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': card.blob })]);
            setStatus(chinese ? '已复制 PNG。' : 'PNG copied.');
          } catch {
            setStatus(chinese ? '复制失败，可以下载 PNG。' : 'Could not copy the image. You can download the PNG.');
          }
        }

        const problem =
          error ||
          (cover.status === 'unavailable' ? (chinese ? '未找到视频封面。' : 'The video cover is unavailable.') : '');
        return (
          <Viewer
            {...mount}
            zh={chinese}
            title={chinese ? '视频分享卡片' : 'Video share card'}
            closeIcon={<X size={20} aria-hidden="true" />}
          >
            <div className="grid min-h-0 place-items-center overflow-auto bg-muted/45 p-3 sm:p-5">
              {card ? (
                <img
                  src={card.url}
                  width={1200}
                  height={1000}
                  alt={chinese ? `${card.title} 的分享卡片` : `Share card for ${card.title}`}
                  className="block h-auto max-h-[calc(100dvh-205px)] w-auto max-w-full rounded-lg object-contain"
                />
              ) : (
                <div className="grid min-h-44 place-content-center justify-items-center gap-3 text-center">
                  {problem ? (
                    <>
                      <p role="alert">{problem}</p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setError('');
                          covers.retry(player.id);
                        }}
                      >
                        {chinese ? '重试' : 'Retry'}
                      </Button>
                    </>
                  ) : (
                    <p role="status" className="flex items-center gap-2">
                      <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      {chinese ? '正在生成分享卡片…' : 'Generating share card…'}
                    </p>
                  )}
                </div>
              )}
            </div>
            <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">
              <p role="status" className="mr-auto max-w-full text-xs text-muted-foreground empty:sr-only">
                {status}
              </p>
              <Button type="button" variant="outline" disabled={!card} onClick={() => void copy()}>
                <Clipboard size={16} aria-hidden="true" /> {chinese ? '复制 PNG' : 'Copy PNG'}
              </Button>
              <Button
                type="button"
                disabled={!card}
                onClick={() => {
                  if (card) downloadBlob(card.blob, `${site}-${player.mediaId}-share.png`);
                }}
              >
                <Download size={16} aria-hidden="true" /> {chinese ? '下载 PNG' : 'Download PNG'}
              </Button>
            </footer>
          </Viewer>
        );
      }

      ctx.onDispose(
        ctx.get(toolsPanel).add({
          id: 'share-card',
          label: 'Create share card',
          zh: '生成分享卡片',
          icon: <ImagePlus size={17} aria-hidden="true" />,
          open() {
            const player = service.current();
            if (!player || player.mediaId !== page.mediaId()) return;
            activePlayer = player;
            modal.open((mount) => <ShareCard {...mount} player={player} />);
          },
        }),
      );
    },
  });
}
