import { Button } from '@frametica/ui/button';
import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, SlidersHorizontal, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { tool } from './tool';
import type { Controls } from './tool';

const defaults = {
  angle: 0,
  mirrorX: false,
  mirrorY: false,
  zoom: 100,
  brightness: 100,
  contrast: 100,
  saturation: 100,
};
const sliders = [
  ['zoom', 'Zoom', '缩放', 25, 300, 5],
  ['brightness', 'Brightness', '亮度', 25, 200, 1],
  ['contrast', 'Contrast', '对比度', 0, 200, 1],
  ['saturation', 'Saturation', '饱和度', 0, 200, 1],
] as const;

// Use individual transform properties so the site's own transform remains intact. Restore only
// properties we still own, preserving priorities and subsequent changes made by the page.
function styles(video: HTMLElement) {
  const { style } = video;
  const saved = new Map<string, { value: string; priority: string; applied: string }>();
  return (name: string, next?: string) => {
    const value = style.getPropertyValue(name);
    const priority = style.getPropertyPriority(name);
    const previous = saved.get(name);
    const owned = previous && value === previous.applied && priority === 'important';
    if (!next) {
      if (owned) style.setProperty(name, previous.value, previous.priority);
      saved.delete(name);
    } else if (!owned || value !== next) {
      style.setProperty(name, next, 'important');
      saved.set(name, {
        value: owned ? previous.value : value,
        priority: owned ? previous.priority : priority,
        applied: style.getPropertyValue(name),
      });
    }
  };
}

export const transform = tool(
  {
    id: 'video-transform',
    icon: 'sliders',
    group: 'playback',
    label: 'Picture adjustments',
    description: 'Zoom, rotate, mirror and adjust the colors of this video.',
    zh: { label: '画面调整', description: '缩放、旋转、镜像视频画面，调整亮度、对比度和饱和度。' },
    permissions: ['page.style'],
  },
  SlidersHorizontal,
  ({ video, signal, show }) => {
    let values = defaults;
    const set = styles(video);
    const filter = getComputedStyle(video).filter;
    function apply() {
      const { angle, zoom, mirrorX, mirrorY, brightness, contrast, saturation } = values;
      const sideways = angle % 180 !== 0;
      const { clientWidth: w, clientHeight: h } = video;
      const fit = sideways && w && h ? Math.min(h / w, w / h) : 1;
      const factor = (zoom * fit) / 100;
      const scaleX = factor * (mirrorX ? -1 : 1);
      const scaleY = factor * (mirrorY ? -1 : 1);
      const scaled = scaleX !== 1 || scaleY !== 1;
      set('transform-origin', angle || scaled ? 'center' : undefined);
      set('rotate', angle ? angle + 'deg' : undefined);
      set('scale', scaled ? scaleX + ' ' + scaleY : undefined);
      set(
        'filter',
        brightness === 100 && contrast === 100 && saturation === 100
          ? undefined
          : [
              filter === 'none' ? '' : filter,
              'brightness(' + brightness + '%)',
              'contrast(' + contrast + '%)',
              'saturate(' + saturation + '%)',
            ]
              .join(' ')
              .trim(),
      );
    }
    const observer = new ResizeObserver(apply);
    observer.observe(video);
    signal.addEventListener(
      'abort',
      () => {
        observer.disconnect();
        values = defaults;
        apply();
      },
      { once: true },
    );

    function Adjust({ t }: Controls) {
      const [view, render] = useState(values);
      function update(next: Partial<typeof defaults>) {
        values = { ...values, ...next };
        apply();
        render(values);
      }
      return (
        <>
          <div className="flex items-center justify-between gap-1">
            <Button
              size="icon"
              type="button"
              variant="outline"
              aria-label={t('Rotate left', '向左旋转')}
              onClick={() => update({ angle: (view.angle + 270) % 360 })}
            >
              <RotateCcw size={17} aria-hidden="true" />
            </Button>
            <span className="w-12 text-center font-medium tabular-nums">{view.angle}°</span>
            <Button
              size="icon"
              type="button"
              variant="outline"
              aria-label={t('Rotate right', '向右旋转')}
              onClick={() => update({ angle: (view.angle + 90) % 360 })}
            >
              <RotateCw size={17} aria-hidden="true" />
            </Button>
            <span className="mx-1 h-5 border-l border-border" />
            <Button
              size="icon"
              type="button"
              variant={view.mirrorX ? 'default' : 'outline'}
              aria-label={t('Mirror horizontally', '水平镜像')}
              aria-pressed={view.mirrorX}
              onClick={() => update({ mirrorX: !view.mirrorX })}
            >
              <FlipVertical2 size={18} aria-hidden="true" />
            </Button>
            <Button
              size="icon"
              type="button"
              variant={view.mirrorY ? 'default' : 'outline'}
              aria-label={t('Mirror vertically', '垂直镜像')}
              aria-pressed={view.mirrorY}
              onClick={() => update({ mirrorY: !view.mirrorY })}
            >
              <FlipHorizontal2 size={18} aria-hidden="true" />
            </Button>
          </div>
          {sliders.map(([key, en, zh, min, max, step]) => (
            <label key={key} className="grid grid-cols-[1fr_auto] gap-y-1.5">
              <span>{t(en, zh)}</span>
              <span className="text-primary tabular-nums">{view[key]}%</span>
              <input
                type="range"
                aria-label={t(en, zh)}
                value={view[key]}
                min={min}
                max={max}
                step={step}
                onChange={(event) => update({ [key]: event.currentTarget.valueAsNumber })}
                aria-valuetext={view[key] + '%'}
                className="col-span-2 h-4 w-full cursor-pointer appearance-none accent-primary focus-visible:outline-ring forced-colors:appearance-auto [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[var(--fm-highlight)] [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--fm-highlight)]"
                style={{
                  background:
                    'linear-gradient(to right, var(--fm-highlight) ' +
                    ((view[key] - min) / (max - min)) * 100 +
                    '%, var(--fm-border) 0) center / 100% 4px no-repeat',
                }}
              />
            </label>
          ))}
          <Button type="button" variant="outline" onClick={() => update(defaults)}>
            <Undo2 size={15} aria-hidden="true" />
            {t('Reset picture', '还原画面')}
          </Button>
        </>
      );
    }
    return { open: () => show(Adjust) };
  },
);
