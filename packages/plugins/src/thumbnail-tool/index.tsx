import { players, thumbnails } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { ToolCard, ToolStatus } from '@frametica/ui/tool-card';
import { toolsPanel } from '@frametica/ui/tools';
import { Copy, ExternalLink, Image } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';

export const thumbnailTool = definePlugin({
  id: 'thumbnail-tool',
  requires: [players, thumbnails, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const covers = ctx.get(thumbnails);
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
    function Cover() {
      const url = useSyncExternalStore(subscribe, snapshot);
      const [feedback, setFeedback] = useState<{ url: string; message: string }>();
      async function copy() {
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          setFeedback({ url, message: 'Link copied.' });
        } catch {
          setFeedback({ url, message: 'Open the image to copy its address.' });
        }
      }
      return (
        <ToolCard title="Video cover" icon={<Image size={15} aria-hidden="true" />}>
          {url && (
            <img
              src={url}
              alt="Video cover"
              loading="lazy"
              className="aspect-video w-full rounded-lg bg-muted object-contain"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!url}
              aria-label="Open video thumbnail"
              onClick={() => {
                if (url) window.open(url, '_blank', 'noopener,noreferrer');
              }}
            >
              <ExternalLink size={15} aria-hidden="true" />
              Open image
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!url}
              aria-label="Copy video thumbnail link"
              onClick={() => {
                void copy();
              }}
            >
              <Copy size={15} aria-hidden="true" />
              Copy link
            </Button>
          </div>
          <ToolStatus>
            {url ? (feedback?.url === url ? feedback.message : '') : 'Cover unavailable or still loading.'}
          </ToolStatus>
        </ToolCard>
      );
    }
    ctx.onDispose(ctx.get(toolsPanel).add({ id: 'thumbnail', View: Cover }));
  },
});
