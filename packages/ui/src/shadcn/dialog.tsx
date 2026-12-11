// Adapted from shadcn/ui's Base UI dialog. See licenses/shadcn.txt.
import { Dialog as Primitive } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

export const Dialog = Primitive.Root;
export const DialogTitle = Primitive.Title;
export const DialogDescription = Primitive.Description;

export function LightboxContent({ portal, children }: { portal: HTMLElement; children: ReactNode }) {
  return (
    <Primitive.Portal container={portal}>
      <Primitive.Backdrop className="fixed inset-0 z-[2147483100] bg-black/90" />
      <Primitive.Popup
        data-slot="lightbox"
        finalFocus={false}
        className="pointer-events-none fixed inset-0 z-[2147483101] h-dvh w-screen overflow-hidden outline-none"
      >
        {children}
      </Primitive.Popup>
    </Primitive.Portal>
  );
}

export function DialogContent({
  portal,
  children,
  size = 'settings',
  ...props
}: Primitive.Popup.Props & {
  portal: HTMLElement;
  size?: 'settings' | 'viewer';
}) {
  return (
    <Primitive.Portal container={portal}>
      <Primitive.Backdrop data-slot="dialog-overlay" className="fixed inset-0 z-[2147483100] bg-black/45" />
      <Primitive.Popup
        data-slot="dialog-content"
        className={`fixed top-1/2 left-1/2 z-[2147483101] flex max-h-[calc(100dvh-32px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-background text-sm text-foreground shadow-surface outline-none ${size === 'viewer' ? 'w-[min(860px,calc(100vw-32px))]' : 'w-[min(760px,calc(100vw-32px))]'}`}
        {...props}
      >
        {children}
      </Primitive.Popup>
    </Primitive.Portal>
  );
}
