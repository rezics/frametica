import { useEffect, useRef, useState } from 'react';

const fitted = { scale: 1, x: 0, y: 0 };

export function ZoomImage({
  url,
  alt,
  pending,
  loaded,
  failed,
}: {
  url: string;
  alt: string;
  pending: boolean;
  loaded: () => void;
  failed: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number }>(null);
  const [view, setView] = useState(fitted);

  useEffect(() => {
    const target = stage.current;
    const picture = image.current;
    if (!target || !picture) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = target.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      setView((current) => {
        const scale = Math.max(1, Math.min(6, current.scale * Math.exp(-delta * 0.002)));
        if (scale === 1) return fitted;
        const ratio = scale / current.scale;
        return { scale, x: x + (current.x - x) * ratio, y: y + (current.y - y) * ratio };
      });
    };
    picture.addEventListener('wheel', wheel, { passive: false });
    return () => picture.removeEventListener('wheel', wheel);
  }, []);

  return (
    <div ref={stage} className="absolute inset-0 grid place-items-center px-4 py-[64px] sm:px-12">
      <img
        ref={image}
        src={url}
        alt={alt}
        draggable={false}
        onLoad={loaded}
        onError={failed}
        data-zoom={view.scale.toFixed(2)}
        className={`pointer-events-auto max-h-[calc(100dvh-128px)] max-w-full touch-none rounded-sm object-contain ${pending ? 'invisible' : ''} ${view.scale > 1 ? 'cursor-grab' : 'cursor-zoom-in'}`}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        onDoubleClick={() => setView(fitted)}
        onPointerDown={(event) => {
          if (view.scale <= 1 || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: view.x, startY: view.y };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.id !== event.pointerId) return;
          setView((current) => ({
            ...current,
            x: start.startX + event.clientX - start.x,
            y: start.startY + event.clientY - start.y,
          }));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      />
    </div>
  );
}
