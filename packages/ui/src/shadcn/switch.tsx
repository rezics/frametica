// Adapted from shadcn/ui's Base UI switch. See licenses/shadcn.txt.
import { Switch as Primitive } from '@base-ui/react/switch';

export function Switch(props: Primitive.Root.Props) {
  return (
    <Primitive.Root
      data-slot="switch"
      className="group/switch inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-input bg-input px-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-checked:border-primary data-checked:bg-primary data-disabled:opacity-50 motion-reduce:transition-none"
      {...props}
    >
      <Primitive.Thumb
        data-slot="switch-thumb"
        className="block size-3.5 rounded-full bg-background transition-transform group-data-checked/switch:translate-x-4 group-data-checked/switch:bg-primary-foreground motion-reduce:transition-none"
      />
    </Primitive.Root>
  );
}
