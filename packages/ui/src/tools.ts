import { capability, notifications } from '@frametica/core';
import type { ReactNode } from 'react';

export interface ToolWidget {
  id: string;
  label: string;
  zh?: string;
  icon: ReactNode;
  open: () => void;
  /** Only page tools can run without a current player. */
  scope?: 'player' | 'page';
  placement?: 'header';
}

export type ToolRegistry = ReturnType<typeof createToolsRegistry>;

export const toolsPanel = capability<ToolRegistry>('tools-panel');

export function orderedTools(widgets: readonly ToolWidget[], order: readonly string[]) {
  const positions = new Map(order.map((id, index) => [id, index]));
  return widgets
    .filter(({ placement }) => !placement)
    .sort((a, b) => (positions.get(a.id) ?? order.length) - (positions.get(b.id) ?? order.length));
}

export function createToolsRegistry() {
  const changes = notifications();
  let widgets: readonly ToolWidget[] = [];
  return {
    get: () => widgets,
    watch: changes.watch,
    add(widget: ToolWidget) {
      if (widgets.some(({ id }) => id === widget.id)) throw new Error(`Duplicate tool widget ${widget.id}`);
      widgets = [...widgets, widget];
      changes.emit();
      return () => {
        widgets = widgets.filter((item) => item !== widget);
        changes.emit();
      };
    },
  };
}
