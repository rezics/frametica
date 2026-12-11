// Adapted from shadcn/ui's Base UI button. See licenses/shadcn.txt.
import { Button as Primitive } from '@base-ui/react/button';
import { IconTooltip } from './tooltip';

const variants = {
  default: 'border-transparent bg-primary text-primary-foreground hover:opacity-90',
  outline: 'border-border bg-background hover:bg-muted',
  ghost: 'border-transparent hover:bg-muted',
  overlay: 'border-transparent bg-black/65 text-white hover:bg-black/90',
} as const;

export function Button({
  className = '',
  variant = 'default',
  size = 'default',
  tooltip = true,
  title,
  ...props
}: Primitive.Props & {
  className?: string;
  variant?: keyof typeof variants;
  size?: 'default' | 'sm' | 'icon' | 'icon-sm';
  tooltip?: boolean;
}) {
  const padding = { default: 'h-9 px-3.5', sm: 'h-8 px-2.5 text-xs', icon: 'size-9', 'icon-sm': 'size-8' }[size];
  const hint =
    tooltip && !props.disabled && (size === 'icon' || size === 'icon-sm') ? title || props['aria-label'] : undefined;
  const button = (
    <Primitive
      data-slot="button"
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border text-sm font-medium whitespace-nowrap outline-none transition-colors select-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 motion-reduce:transition-none ${variants[variant]} ${padding} ${className}`}
      title={hint ? undefined : title}
      {...props}
    />
  );
  return hint ? <IconTooltip label={hint}>{button}</IconTooltip> : button;
}
