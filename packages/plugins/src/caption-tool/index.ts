import { exportCaptions, players, toolsPanel } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { downloadBlob } from '../shared/download';
import { toolAction, toolHeading, toolStatus } from '../shared/tool-widget';

export const captionTool = definePlugin({
  id: 'caption-tool',
  requires: [exportCaptions, players, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const save = ctx.get(exportCaptions);
    ctx.onDispose(ctx.get(toolsPanel).add({
      id: 'captions',
      mount(container, signal) {
        const button = toolAction('Download VTT', 'download', 'Download subtitles as VTT');
        const status = toolStatus();
        container.append(toolHeading('Subtitles', 'captions'), button, status);
        let request: AbortController | undefined;
        let lastId: string | undefined;
        function refresh() {
          const player = service.current();
          const id = player && JSON.stringify([player.id, player.mediaId]);
          if (id !== lastId) {
            request?.abort();
            request = undefined;
            lastId = id;
            status.textContent = '';
          }
          button.disabled = !player || !!request;
        }
        const unsubscribe = service.watch(refresh);
        signal.addEventListener('abort', () => { unsubscribe(); request?.abort(); }, { once: true });
        button.addEventListener('click', async () => {
          const player = service.current();
          if (!player || request) return;
          const running = new AbortController();
          request = running;
          button.disabled = true;
          status.textContent = 'Loading the current transcript…';
          try {
            const { blob, filename } = await save(player.id, running.signal);
            if (running.signal.aborted) return;
            downloadBlob(blob, filename);
            status.textContent = 'Subtitle file downloaded.';
          } catch (error) {
            if (!running.signal.aborted) status.textContent = error instanceof Error ? error.message : 'Could not export subtitles.';
          } finally {
            if (request === running) request = undefined;
            if (!signal.aborted) refresh();
          }
        }, { signal });
        refresh();
      },
    }));
  },
});
