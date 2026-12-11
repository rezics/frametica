import type { ReactNode } from 'react';

export function ToolCard({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <article className="space-y-2.5 rounded-xl border border-border bg-background p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
          {icon}
        </span>
        {title}
      </h3>
      {children}
    </article>
  );
}

export function ToolStatus({ children }: { children: string }) {
  return (
    <p role="status" className="text-xs text-muted-foreground empty:sr-only">
      {children}
    </p>
  );
}
