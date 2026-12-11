import { capability, notifications } from '@frametica/core';
import type { ReactNode } from 'react';

interface ToolWidget {
  id: string;
  label: string;
  icon: ReactNode;
  open: () => void;
  placement?: 'header';
}

export const toolsPanel = capability<{ add(widget: ToolWidget): () => void }>('tools-panel');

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
