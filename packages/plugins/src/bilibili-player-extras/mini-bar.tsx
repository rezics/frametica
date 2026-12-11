import { Button } from '@frametica/ui/button';
import { createUiSurface } from '@frametica/ui/surface';
import { ArrowUpToLine, GripVertical, PictureInPicture, X } from 'lucide-react';
import { useRef } from 'react';

export interface Position {
  x: number;
  y: number;
}
interface Actions {
  move(dx: number, dy: number): void;
  reset(): void;
  restore(): void;
  dismiss(): void;
}
export const headerHeight = 36;

export function createPlaceholder(host: HTMLElement, restore: () => void, zh: boolean) {
  const surface = createUiSurface(host);
  surface.render(
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted text-foreground">
      <PictureInPicture size={32} className="text-primary" aria-hidden="true" />
      <p className="text-sm">{zh ? '视频已在迷你窗口中打开' : 'This video is open in the mini player.'}</p>
      <Button type="button" size="sm" onClick={restore}>
        {zh ? '在此还原' : 'Restore here'}
      </Button>
    </div>,
  );
  return () => surface.dispose();
}

function Header({ actions, zh, title, manual }: { actions: Actions; zh: boolean; title: string; manual: boolean }) {
  const drag = useRef<Position | undefined>(undefined);
  const hint = zh
    ? '拖动或使用方向键移动，按 Home 还原位置'
    : 'Drag or move with arrow keys. Home resets the position.';
  return (
    <div
      role="group"
      aria-label={zh ? '迷你播放器控制' : 'Mini player controls'}
      className="flex h-9 items-center rounded-t-lg border border-b-0 border-border bg-background pr-1 text-sm text-foreground"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          actions.dismiss();
        }
      }}
    >
      <div
        ref={(element) => {
          if (manual) element?.focus({ preventScroll: true });
        }}
        role="group"
        tabIndex={0}
        aria-label={hint}
        title={hint}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home"
        className="flex h-full min-w-0 flex-1 touch-none items-center gap-1.5 rounded-tl-lg px-2 outline-none select-none cursor-grab active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          actions.move(event.clientX - drag.current.x, event.clientY - drag.current.y);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onLostPointerCapture={() => {
          drag.current = undefined;
        }}
        onDoubleClick={() => actions.reset()}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 48 : 12;
          switch (event.key) {
            case 'ArrowLeft':
              actions.move(-step, 0);
              break;
            case 'ArrowRight':
              actions.move(step, 0);
              break;
            case 'ArrowUp':
              actions.move(0, -step);
              break;
            case 'ArrowDown':
              actions.move(0, step);
              break;
            case 'Home':
              actions.reset();
              break;
            default:
              return;
          }
          event.preventDefault();
        }}
      >
        <GripVertical size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate text-xs font-medium">{title}</span>
      </div>
      <Button
        size="icon-sm"
        type="button"
        variant="ghost"
        aria-label={zh ? '返回播放器' : 'Return to player'}
        onClick={() => actions.restore()}
      >
        <ArrowUpToLine size={15} aria-hidden="true" />
      </Button>
      <Button
        size="icon-sm"
        type="button"
        variant="ghost"
        aria-label={zh ? '关闭迷你播放器' : 'Dismiss mini player'}
        onClick={() => actions.dismiss()}
      >
        <X size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}

export function createBar(actions: Actions, zh: boolean, manual: boolean) {
  const host = document.createElement('div');
  host.dataset.frameticaMiniBar = '';
  host.style.cssText =
    'position:fixed;z-index:2147482011;pointer-events:auto;box-shadow:0 -2px 18px #0002;border-radius:10px 10px 0 0';
  document.body.append(host);
  const surface = createUiSurface(host);
  const title =
    (document.querySelector('h1.video-title')?.textContent || document.title.split('_哔哩哔哩')[0])?.trim() ||
    (zh ? '迷你播放器' : 'Mini player');
  surface.render(<Header actions={actions} zh={zh} title={title} manual={manual} />);
  return {
    position(x: number, y: number, width: number) {
      host.style.left = x + 'px';
      host.style.top = y + 'px';
      host.style.width = width + 'px';
    },
    dispose: () => surface.dispose(),
  };
}
