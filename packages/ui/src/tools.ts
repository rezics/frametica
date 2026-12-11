import { capability, notifications } from '@frametica/core';
import type { ComponentType } from 'react';

interface ToolWidget {
  id: string;
  View: ComponentType;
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
