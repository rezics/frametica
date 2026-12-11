// Adapted from shadcn/ui's Base UI tooltip. See licenses/shadcn.txt.
import { Tooltip } from '@base-ui/react/tooltip';
import { createContext, useContext } from 'react';
import type { ReactElement, ReactNode } from 'react';

const TooltipPortal = createContext<HTMLElement | null>(null);

export function SurfaceTooltips({ portal, children }: { portal: HTMLElement; children: ReactNode }) {
  return (
    <TooltipPortal.Provider value={portal}>
      <Tooltip.Provider delay={300}>{children}</Tooltip.Provider>
    </TooltipPortal.Provider>
  );
}

export function IconTooltip({ label, children }: { label: string; children: ReactElement }) {
  const portal = useContext(TooltipPortal);
  if (!portal) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal container={portal}>
        <Tooltip.Positioner sideOffset={6} className="z-[2147483105]">
          <Tooltip.Popup
            role="tooltip"
            className="rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-surface"
          >
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
