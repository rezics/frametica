import type { ToolbarContribution, ToolbarSlot, ToolbarSurface } from '@frametica/contracts';

export interface Placement {
  surface: ToolbarSurface;
  slot: ToolbarSlot;
}

export function selectSlot(contribution: ToolbarContribution, surfaces: readonly ToolbarSurface[]) {
  let best: Placement | undefined;
  let bestRank: number[] | undefined;
  for (const surface of surfaces) {
    for (const slot of surface.slots) {
      if (!slot.container.isConnected || (slot.before && slot.before.parentElement !== slot.container)) continue;
      const roleIndex = contribution.roles.findIndex((role) => slot.roles.includes(role));
      if (roleIndex < 0) continue;
      const layoutMatches = Object.entries(contribution.layout ?? {}).filter(
        ([key, value]) => slot.layout[key as keyof ToolbarSlot['layout']] === value,
      ).length;
      const rank = [
        surface.kind === 'native' ? 0 : 1,
        roleIndex,
        contribution.anchor && contribution.anchor === slot.anchor ? 0 : 1,
        -layoutMatches,
      ];
      const firstDifference = bestRank?.findIndex((value, index) => value !== rank[index]);
      if (
        !bestRank ||
        (firstDifference !== undefined && firstDifference >= 0 && rank[firstDifference]! < bestRank[firstDifference]!)
      ) {
        best = { surface, slot };
        bestRank = rank;
      }
    }
  }
  return best;
}
