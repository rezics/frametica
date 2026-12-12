import { Button } from '@frametica/ui/button';
import { Repeat2, StepBack, StepForward, Trash2 } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { state, tool } from './tool';
import type { Controls, Session } from './tool';

function canSeek(video: Session['video'], target: number) {
  if (!Number.isFinite(target)) return false;
  const ranges = video.seekable;
  // Some custom players only expose currentTime. Native ranges can move as a live stream advances.
  if (!ranges) return true;
  for (let i = 0; i < ranges.length; i++) {
    if (target >= ranges.start(i) && target <= ranges.end(i)) return true;
  }
  return false;
}

function clock(seconds: number) {
  if (!Number.isFinite(seconds)) return '–:––';
  const time = Math.max(0, Math.round(seconds * 1000));
  return (
    Math.floor(time / 60000) +
    ':' +
    String(Math.floor(time / 1000) % 60).padStart(2, '0') +
    '.' +
    String(time % 1000).padStart(3, '0')
  );
}
function Clock({ video }: { video: Session['video'] }) {
  const [time, setTime] = useState(video.currentTime);
  useEffect(() => {
    const update = () => setTime(video.currentTime);
    video.addEventListener('timeupdate', update);
    video.addEventListener('seeked', update);
    return () => {
      video.removeEventListener('timeupdate', update);
      video.removeEventListener('seeked', update);
    };
  }, [video]);
  return <span className="text-lg font-semibold tabular-nums">{clock(time)}</span>;
}

interface Segment {
  a: number;
  b?: number;
  active: boolean;
  error?: 'order' | 'seek';
}
const empty: Segment = { a: 0, active: false };

export const abLoop = tool(
  {
    id: 'ab-loop',
    icon: 'repeat',
    label: 'A–B loop',
    group: 'playback',
    description: 'Mark two points to repeat part of the video. Use Alt+[ and Alt+] while watching.',
    zh: { label: 'AB 循环', description: '使用 Alt+[ 和 Alt+] 标记起点和终点，循环播放视频片段。' },
    permissions: ['player.control'],
  },
  Repeat2,
  ({ video, signal, show, current }) => {
    const range = state(empty);
    let handle: number | undefined;
    function stopFrame() {
      if (handle !== undefined) video.cancelVideoFrameCallback?.(handle);
      handle = undefined;
    }
    function disable(error?: Segment['error']) {
      stopFrame();
      range.set({ ...range.get(), active: false, error });
    }
    function check() {
      const { a, b, active } = range.get();
      if (
        !active ||
        signal.aborted ||
        b === undefined ||
        video.seeking ||
        (video.currentTime >= a - 0.01 && video.currentTime < b)
      )
        return;
      const player = current();
      if (!player) return;
      const ended = video.ended;
      try {
        if (!canSeek(video, a)) return disable('seek');
        player.seek(a);
        if (ended) void video.play?.().catch(() => disable('seek'));
      } catch {
        disable('seek');
      }
    }
    // Prefer decoded frame timing for short segments. Custom players may only expose timeupdate.
    function schedule() {
      if (handle !== undefined || signal.aborted || !range.get().active || video.paused) return;
      handle = video.requestVideoFrameCallback?.(() => {
        handle = undefined;
        check();
        schedule();
      });
    }
    function start(a: number, b: number | undefined) {
      if (b === undefined || !Number.isFinite(b) || !Number.isFinite(a) || b - a < 0.05) {
        stopFrame();
        range.set({ a, active: false, error: 'order' });
        return;
      }
      range.set({ a, b, active: true });
      check();
      schedule();
    }
    function markA() {
      const { b, active } = range.get();
      const a = video.currentTime;
      if (!Number.isFinite(a)) return;
      if (active && b !== undefined && b - a >= 0.05) start(a, b);
      else {
        stopFrame();
        range.set({ a, b: b !== undefined && b - a >= 0.05 ? b : undefined, active: false });
      }
    }
    function markB() {
      start(range.get().a, video.currentTime);
    }
    function toggle() {
      const { active, a, b } = range.get();
      if (active) disable();
      else start(a, b);
    }
    function reset() {
      stopFrame();
      range.set(empty);
    }
    for (const event of ['timeupdate', 'seeked', 'ended']) video.addEventListener(event, check, { signal });
    video.addEventListener('play', schedule, { signal });
    video.addEventListener('pause', stopFrame, { signal });
    signal.addEventListener('abort', stopFrame, { once: true });

    function Loop({ t }: Controls) {
      const { a, b, active, error } = range.useValue();
      return (
        <>
          <div className="flex items-center justify-between">
            <Clock video={video} />
            <span className="text-xs text-muted-foreground">
              {active ? t('Looping', '循环中') : t('Not looping', '未循环')}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <Button variant="outline" type="button" onClick={markA}>
              {t('Set A', '设为起点 A')}
            </Button>
            <Button variant="outline" type="button" onClick={markB}>
              {t('Set B', '设为终点 B')}
            </Button>
            <span className="font-medium tabular-nums">{clock(a)}</span>
            <span className="font-medium tabular-nums">{b === undefined ? '–:––' : clock(b)}</span>
          </div>
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error === 'order'
                ? t('Set B at least 0.05 seconds after A.', '终点 B 需晚于起点 A 至少 0.05 秒。')
                : t('Unable to seek this video.', '无法跳转到指定位置。')}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t(
                'Seek to each point and mark it. Setting B starts the loop.',
                '拖动进度条后标记起点和终点，设置终点后自动循环。',
              )}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              className="flex-1"
              type="button"
              variant={active ? 'outline' : 'default'}
              disabled={b === undefined}
              onClick={toggle}
            >
              <Repeat2 size={16} aria-hidden="true" />
              {active ? t('Stop loop', '停止循环') : t('Start loop', '开始循环')}
            </Button>
            <Button
              size="icon"
              type="button"
              variant="ghost"
              onClick={reset}
              aria-label={t('Clear points', '清除标记')}
            >
              <Trash2 size={16} aria-hidden="true" />
            </Button>
          </div>
        </>
      );
    }
    return { open: () => show(Loop), markA, markB, toggle };
  },
  [
    { id: 'start', label: 'Mark loop start', zh: '标记循环起点', key: 'Alt+[', run: (c) => c.markA() },
    { id: 'end', label: 'Mark loop end', zh: '标记循环终点', key: 'Alt+]', run: (c) => c.markB() },
    { id: 'toggle', label: 'Toggle A–B loop', zh: '开关 AB 循环', run: (c) => c.toggle() },
  ],
);

const fpsOptions = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60, 120];

export const frameStep = tool(
  {
    id: 'frame-step',
    icon: 'film',
    label: 'Frame step',
    group: 'playback',
    description: 'Pause and step by the selected frame interval with Alt+comma or Alt+period.',
    zh: { label: '逐帧播放', description: '按 Alt+逗号 或 Alt+句号 暂停播放，按设定帧率逐帧查看。' },
    settings: {
      frameRate: {
        type: 'number',
        label: 'Frame rate (fps)',
        zh: '视频帧率 (fps)',
        default: 30,
        min: 1,
        max: 240,
        step: 0.001,
      },
    },
    permissions: ['player.control'],
  },
  StepForward,
  ({ current, video, settings, show }) => {
    const error = state(false);
    function step(direction: number) {
      const player = current();
      if (!player) return;
      try {
        const seconds = direction / Number(settings.options('frame-step').frameRate);
        const end = video.duration ?? Infinity;
        const target = Math.min(Number.isFinite(end) ? end : Infinity, Math.max(0, player.time + seconds));
        if (!video.pause || !canSeek(video, target)) throw new Error('Playback cannot be stepped');
        video.pause();
        player.seek(target);
        error.set(false);
      } catch {
        error.set(true);
        show(Step);
      }
    }
    function Step({ t }: Controls) {
      const failed = error.useValue();
      const prefs = useSyncExternalStore(settings.watch, settings.get);
      const fps = Number(prefs.options['frame-step']?.frameRate);
      const [saveError, setSaveError] = useState(false);
      const rates = fpsOptions.includes(fps) ? fpsOptions : [...fpsOptions, fps].sort((a, b) => a - b);
      return (
        <>
          <div className="flex items-center justify-between gap-2">
            <Clock video={video} />
            <select
              aria-label={t('Frame rate', '视频帧率')}
              value={fps}
              className="fm-input rounded-lg border border-input bg-background px-2 py-1.5 text-sm"
              onChange={(event) => {
                setSaveError(false);
                void settings
                  .setOptions('frame-step', { frameRate: Number(event.currentTarget.value) })
                  .catch(() => setSaveError(true));
              }}
            >
              {rates.map((rate) => (
                <option key={rate} value={rate}>
                  {rate} fps
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => step(-1)}>
              <StepBack size={15} aria-hidden="true" />
              {t('Previous', '上一帧')}
            </Button>
            <Button type="button" onClick={() => step(1)}>
              {t('Next', '下一帧')}
              <StepForward size={15} aria-hidden="true" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              'Match the video’s frame rate. Each step seeks by 1/fps seconds.',
              '选择与视频匹配的帧率，每次跳转 1/fps 秒。',
            )}
          </p>
          {(failed || saveError) && (
            <p role="alert" className="text-xs text-destructive">
              {failed
                ? t('This video cannot be stepped.', '当前视频不支持逐帧跳转。')
                : t('Could not save the frame rate.', '无法保存帧率设置。')}
            </p>
          )}
        </>
      );
    }
    return { open: () => show(Step), step };
  },
  [
    { id: 'previous', key: 'Alt+,', repeat: true, label: 'Previous frame', zh: '上一帧', run: (c) => c.step(-1) },
    { id: 'next', key: 'Alt+.', repeat: true, label: 'Next frame', zh: '下一帧', run: (c) => c.step(1) },
  ],
);
