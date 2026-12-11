import { toolbar } from '@frametica/contracts';
import type { ToolbarSlot } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

function nativeSlot(root: HTMLElement, side: 'left' | 'right'): ToolbarSlot | undefined {
  const container = root.querySelector<HTMLElement>(`.ytp-${side}-controls`);
  if (!container?.getClientRects().length || container.closest('[hidden]')) return undefined;
  const anchor = container.querySelector<HTMLElement>(':scope > .ytp-fullscreen-button') ?? undefined;
  return {
    id: side,
    roles: side === 'left' ? ['playback'] : ['capture', 'utility'],
    layout: { edge: 'bottom', orientation: 'horizontal', align: side === 'left' ? 'start' : 'end' },
    container,
    before: anchor,
    anchor: anchor ? 'fullscreen' : undefined,
  };
}

export const youtubeToolbarSlots = definePlugin({
  id: 'youtube-toolbar-slots',
  requires: [toolbar],
  activate(ctx) {
    ctx.onDispose(ctx.get(toolbar).addSurfaceProvider(({ root }) => [{
      id: 'youtube-controls',
      kind: 'native',
      slots: [nativeSlot(root, 'left'), nativeSlot(root, 'right')].filter((slot) => slot !== undefined),
    }]));
  },
});
