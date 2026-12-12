import type { ReactNode } from 'react';
import { Button } from './shadcn/button';
import { Dialog, DialogContent, DialogTitle } from './shadcn/dialog';
import { createUiSurface } from './surface';

export interface ModalMount {
  portal: HTMLElement;
  close: () => void;
}

export function createModal(
  kind:
    | 'settings'
    | 'cover'
    | 'captions'
    | 'share-card'
    | 'danmaku'
    | 'media-download'
    | 'post-images'
    | 'video-info'
    | 'playback-tools',
) {
  let dispose: (() => void) | undefined;
  return {
    open(render: (mount: ModalMount) => ReactNode) {
      if (dispose) return;
      let opener = document.activeElement;
      while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
      const host = document.createElement('div');
      host.dataset.frameticaModal = kind;
      const parent =
        document.fullscreenElement ?? document.querySelector('[data-frametica-web-fullscreen]') ?? document.body;
      parent.append(host);
      const surface = createUiSurface(host);
      const unmount = () => {
        if (dispose !== unmount) return;
        dispose = undefined;
        surface.dispose();
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      };
      dispose = unmount;
      surface.render(render({ portal: surface.portal, close: () => queueMicrotask(unmount) }));
    },
    dispose(this: void) {
      dispose?.();
    },
  };
}

export function Viewer({
  portal,
  close,
  title,
  closeIcon,
  zh,
  children,
}: ModalMount & {
  title: string;
  closeIcon: ReactNode;
  zh?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent portal={portal} size="viewer" finalFocus={false}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <DialogTitle className="text-lg font-semibold tracking-tight">{title}</DialogTitle>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={zh ? '关闭' + title : `Close ${title.toLowerCase()}`}
            onClick={close}
          >
            {closeIcon}
          </Button>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}
