// Adapted from shadcn/ui's Base UI select. See licenses/shadcn.txt.
import { Select as Primitive } from '@base-ui/react/select';
import type { ReactNode } from 'react';

export function Select<T extends string>({
  items,
  id,
  labelId,
  value,
  onChange,
  disabled,
  compact = false,
  placeholder,
  portal,
  chevron,
  check,
}: {
  items: readonly { label: string; value: T }[];
  id: string;
  labelId: string;
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  compact?: boolean;
  placeholder?: string;
  portal: HTMLElement;
  chevron: ReactNode;
  check: ReactNode;
}) {
  return (
    <Primitive.Root
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
    >
      <Primitive.Trigger
        id={id}
        aria-labelledby={labelId}
        data-slot="select-trigger"
        className={
          compact
            ? 'flex h-8 min-w-0 items-center justify-between gap-1.5 px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring data-disabled:opacity-50'
            : 'flex h-10 min-w-[160px] items-center justify-between gap-3 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring data-disabled:opacity-50'
        }
      >
        <Primitive.Value className={compact ? 'truncate' : undefined} placeholder={placeholder} />
        <Primitive.Icon className="shrink-0 text-muted-foreground">{chevron}</Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal container={portal}>
        <Primitive.Positioner alignItemWithTrigger={false} sideOffset={6} className="z-[2147483102]">
          <Primitive.Popup className="min-w-[var(--anchor-width)] rounded-lg border border-border bg-background p-1 text-sm shadow-surface">
            <Primitive.List>
              {items.map((item) => (
                <Primitive.Item
                  key={item.value}
                  value={item.value}
                  className="flex cursor-default items-center justify-between gap-3 rounded-md px-2.5 py-2 outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <Primitive.ItemText>{item.label}</Primitive.ItemText>
                  <Primitive.ItemIndicator>{check}</Primitive.ItemIndicator>
                </Primitive.Item>
              ))}
            </Primitive.List>
          </Primitive.Popup>
        </Primitive.Positioner>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
