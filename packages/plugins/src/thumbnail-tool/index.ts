import { players, thumbnails, toolsPanel } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element } from '../shared/dom';
import { toolAction, toolHeading, toolStatus } from '../shared/tool-widget';

export const thumbnailTool = definePlugin({
  id: 'thumbnail-tool',
  requires: [players, thumbnails, toolsPanel],
  activate(ctx) {
    const player = ctx.get(players);
    const covers = ctx.get(thumbnails);
    ctx.onDispose(ctx.get(toolsPanel).add({
      id: 'thumbnail',
      mount(container, signal) {
        const heading = toolHeading('Video cover', 'image');
        const preview = element('img');
        preview.alt = 'Video cover';
        preview.loading = 'lazy';
        const actions = element('div');
        actions.className = 'tool-actions';
        const open = toolAction('Open image', 'external-link', 'Open video thumbnail');
        const copy = toolAction('Copy link', 'copy', 'Copy video thumbnail link');
        const status = toolStatus();
        actions.append(open, copy);
        container.append(heading, preview, actions, status);
        const current = () => {
          const active = player.current();
          return active && covers.current(active.id)?.href;
        };
        let shown: string | undefined;
        function refresh() {
          const url = current();
          if (url !== shown || !status.textContent) status.textContent = url ? '' : 'Cover unavailable or still loading.';
          shown = url;
          preview.hidden = !url;
          if (url && preview.src !== url) preview.src = url;
          if (!url) preview.removeAttribute('src');
          open.disabled = copy.disabled = !url;
        }
        open.addEventListener('click', () => {
          const url = current();
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
        }, { signal });
        copy.addEventListener('click', async () => {
          const url = current();
          if (!url) return;
          try {
            await navigator.clipboard.writeText(url);
            if (url === current()) status.textContent = 'Link copied.';
          } catch {
            if (url === current()) status.textContent = 'Open the image to copy its address.';
          }
        }, { signal });
        for (const dispose of [player.watch(refresh), covers.watch(refresh)]) {
          signal.addEventListener('abort', dispose, { once: true });
        }
        refresh();
      },
    }));
  },
});
