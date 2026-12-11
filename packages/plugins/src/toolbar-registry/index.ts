import { toolbar } from '@frametica/contracts';
import type { Player, ToolbarContribution, ToolbarSurface } from '@frametica/contracts';
import { definePlugin, notifications } from '@frametica/core';

export const toolbarRegistry = definePlugin({
  id: 'toolbar-registry',
  provides: [toolbar],
  activate(ctx) {
    const updates = notifications();
    const providers = new Set<(player: Player) => readonly ToolbarSurface[]>();
    const contributions = new Map<string, ToolbarContribution>();
    ctx.provide(toolbar, {
      addSurfaceProvider(provider) {
        providers.add(provider);
        updates.emit();
        return () => {
          providers.delete(provider);
          updates.emit();
        };
      },
      contribute(contribution) {
        if (contributions.has(contribution.id)) throw new Error(`Duplicate contribution ${contribution.id}`);
        contributions.set(contribution.id, contribution);
        updates.emit();
        return () => {
          if (contributions.get(contribution.id) !== contribution) return;
          contributions.delete(contribution.id);
          updates.emit();
        };
      },
      surfaces: (player) => [...providers].flatMap((provider) => provider(player)),
      contributions: () => [...contributions.values()],
      watch: updates.watch,
      invalidate: updates.emit,
    });
  },
});
