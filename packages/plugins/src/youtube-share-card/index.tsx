import { navigation, players, thumbnails } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Clipboard, Download, ImagePlus, LoaderCircle, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { downloadBlob } from '../shared/download';
import { renderShareCard } from './image';
import { readShareCardDetails } from './metadata';

type Card = { blob: Blob; url: string; title: string };

export const youtubeShareCard = definePlugin({
  id: 'youtube-share-card',
  requires: [navigation, players, thumbnails, toolsPanel],
  activate(ctx) {
    const page = ctx.get(navigation);
    const service = ctx.get(players);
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
      const [card, setCard] = useState<Card>();
      const [error, setError] = useState('');
      const [status, setStatus] = useState('');

      useEffect(() => {
        if (cover.status !== 'ready') return;
        const details = readShareCardDetails(player);
        if (!details) {
          setError('The video details are unavailable.');
          return;
        }
        const request = new AbortController();
        let url: string | undefined;
        void renderShareCard(cover.url, details, request.signal).then(
          (blob) => {
            if (request.signal.aborted) return;
            url = URL.createObjectURL(blob);
            setCard({ blob, url, title: details.title });
          },
          () => {
            if (request.signal.aborted) return;
            setError('Could not generate the share card.');
            request.abort();
          },
        );
        return () => {
          request.abort();
          if (url) URL.revokeObjectURL(url);
        };
      }, [cover, player]);

      async function copy() {
        if (!card) return;
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': card.blob })]);
          setStatus('PNG copied.');
        } catch {
          setStatus('Could not copy the image. You can download the PNG.');
        }
      }

      const problem = error || (cover.status === 'unavailable' ? 'The video cover is unavailable.' : '');
      return (
        <Viewer {...mount} title="Video share card" closeIcon={<X size={20} aria-hidden="true" />}>
          <div className="grid min-h-0 place-items-center overflow-auto bg-muted/45 p-3 sm:p-5">
            {card ? (
              <img
                src={card.url}
                width={1200}
                height={1000}
                alt={`Share card for ${card.title}`}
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
                      Retry
                    </Button>
                  </>
                ) : (
                  <p role="status" className="flex items-center gap-2">
                    <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    Generating share card…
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
              <Clipboard size={16} aria-hidden="true" /> Copy PNG
            </Button>
            <Button
              type="button"
              disabled={!card}
              onClick={() => {
                if (card) downloadBlob(card.blob, `youtube-${player.mediaId}-share.png`);
              }}
            >
              <Download size={16} aria-hidden="true" /> Download PNG
            </Button>
          </footer>
        </Viewer>
      );
    }

    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'share-card',
        label: 'Create share card',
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
