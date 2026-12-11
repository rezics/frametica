import { players, readCaptions } from '@frametica/contracts';
import type { CaptionTranscript } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Captions, Copy, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { downloadBlob } from '../shared/download';

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  const unit = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${unit(minutes)}` : minutes}:${unit(seconds % 60)}`;
}

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [readCaptions, players, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const read = ctx.get(readCaptions);
    const viewer = createModal('captions');
    let activeMedia: string | undefined;
    ctx.onDispose(
      service.watch(() => {
        if (service.current()?.mediaId === activeMedia) return;
        activeMedia = undefined;
        viewer.dispose();
      }),
    );
    ctx.onDispose(viewer.dispose);

    function Transcript({ playerId, ...mount }: ModalMount & { playerId: string }) {
      const [transcript, setTranscript] = useState<CaptionTranscript>();
      const [error, setError] = useState('');
      const [status, setStatus] = useState('');
      const [retry, setRetry] = useState(0);
      useEffect(() => {
        const request = new AbortController();
        void read(playerId, request.signal).then(
          (result) => {
            if (!request.signal.aborted) setTranscript(result);
          },
          (reason: unknown) => {
            if (!request.signal.aborted)
              setError(reason instanceof Error ? reason.message : 'Could not load subtitles.');
          },
        );
        return () => request.abort();
      }, [playerId, retry]);
      async function copy() {
        if (!transcript) return;
        try {
          await navigator.clipboard.writeText(transcript.cues.map(({ text }) => text).join('\n'));
          setStatus('Transcript copied.');
        } catch {
          setStatus('Could not copy the transcript.');
        }
      }
      function save() {
        if (!transcript) return;
        try {
          const { blob, filename } = transcript.exportVtt();
          downloadBlob(blob, filename);
          setStatus('Subtitle file downloaded.');
        } catch (reason) {
          setStatus(reason instanceof Error ? reason.message : 'Could not export subtitles.');
        }
      }
      return (
        <Viewer {...mount} title="Subtitles" closeIcon={<X size={18} aria-hidden="true" />}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
            <span className="text-xs text-muted-foreground">
              {transcript ? `${transcript.cues.length} cues` : 'Transcript'}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!transcript}
                onClick={() => {
                  void copy();
                }}
              >
                <Copy size={15} aria-hidden="true" />
                Copy text
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!transcript}
                aria-label="Download subtitles as VTT"
                onClick={save}
              >
                <Download size={15} aria-hidden="true" />
                Download VTT
              </Button>
            </div>
          </div>
          <div className="min-h-0 overflow-auto px-5 py-4">
            {transcript ? (
              <ol aria-label="Transcript" className="space-y-2">
                {transcript.cues.map(({ startMs, text }, index) => (
                  <li
                    key={`${startMs}-${index}`}
                    className="grid grid-cols-[auto_1fr] items-start gap-3 rounded-lg bg-muted px-3 py-2.5"
                  >
                    <span className="min-w-9 pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                      {formatTime(startMs)}
                    </span>
                    <p className="leading-relaxed whitespace-pre-wrap">{text}</p>
                  </li>
                ))}
              </ol>
            ) : error ? (
              <div className="space-y-3 py-2">
                <p role="alert" className="text-destructive">
                  {error}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setError('');
                    setRetry((attempt) => attempt + 1);
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <p role="status" className="py-2 text-muted-foreground">
                Loading transcript…
              </p>
            )}
          </div>
          <p
            role="status"
            className="shrink-0 border-t border-border px-5 py-2.5 text-xs text-muted-foreground empty:sr-only"
          >
            {status}
          </p>
        </Viewer>
      );
    }
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'captions',
        label: 'View subtitles',
        icon: <Captions size={17} aria-hidden="true" />,
        open() {
          const player = service.current();
          if (!player) return;
          activeMedia = player.mediaId;
          viewer.open((mount) => <Transcript playerId={player.id} {...mount} />);
        },
      }),
    );
  },
});
