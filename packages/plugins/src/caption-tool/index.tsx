import { exportCaptions, players } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { ToolCard, ToolStatus } from '@frametica/ui/tool-card';
import { toolsPanel } from '@frametica/ui/tools';
import { Captions as CaptionsIcon, Download } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { downloadBlob } from '../shared/download';

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [exportCaptions, players, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const save = ctx.get(exportCaptions);
    const snapshot = () => {
      const player = service.current();
      return player && JSON.stringify([player.id, player.mediaId]);
    };
    function Captions() {
      const key = useSyncExternalStore(service.watch, snapshot);
      return <CaptionDownload key={key} />;
    }
    function CaptionDownload() {
      const [status, setStatus] = useState('');
      const [busy, setBusy] = useState(false);
      const request = useRef<AbortController>(null);
      useEffect(() => () => request.current?.abort(), []);

      async function download() {
        const player = service.current();
        if (!player || request.current) return;
        const running = new AbortController();
        request.current = running;
        setBusy(true);
        setStatus('Loading the current transcript…');
        try {
          const { blob, filename } = await save(player.id, running.signal);
          if (running.signal.aborted) return;
          downloadBlob(blob, filename);
          setStatus('Subtitle file downloaded.');
        } catch (error) {
          if (!running.signal.aborted)
            setStatus(error instanceof Error ? error.message : 'Could not export subtitles.');
        } finally {
          request.current = null;
          if (!running.signal.aborted) setBusy(false);
        }
      }
      return (
        <ToolCard title="Subtitles" icon={<CaptionsIcon size={15} aria-hidden="true" />}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Download subtitles as VTT"
            disabled={busy}
            onClick={() => {
              void download();
            }}
          >
            <Download size={15} aria-hidden="true" />
            Download VTT
          </Button>
          <ToolStatus>{status}</ToolStatus>
        </ToolCard>
      );
    }
    ctx.onDispose(ctx.get(toolsPanel).add({ id: 'captions', View: Captions }));
  },
});
