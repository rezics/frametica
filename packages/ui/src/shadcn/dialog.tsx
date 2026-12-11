// Adapted from shadcn/ui's Base UI dialog. See licenses/shadcn.txt.
import { Dialog as Primitive } from '@base-ui/react/dialog';

export const Dialog = Primitive.Root;
export const DialogTitle = Primitive.Title;
export const DialogDescription = Primitive.Description;

export function DialogContent({ portal, children, ...props }: Primitive.Popup.Props & { portal: HTMLElement }) {
  return (
    <Primitive.Portal container={portal}>
      <Primitive.Backdrop data-slot="dialog-overlay" className="fixed inset-0 z-[2147483100] bg-black/45" />
      <Primitive.Popup
        data-slot="dialog-content"
        className="fixed top-1/2 left-1/2 z-[2147483101] flex max-h-[calc(100dvh-24px)] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-background text-sm text-foreground shadow-surface outline-none"
        {...props}
      >
        {children}
      </Primitive.Popup>
    </Primitive.Portal>
  );
}
