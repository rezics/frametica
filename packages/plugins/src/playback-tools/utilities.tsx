import { Button } from '@frametica/ui/button';
import { Clock3, Moon, PictureInPicture2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { state, tool } from './tool';
import type { Controls } from './tool';

function remaining(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export const sleepTimer = tool(
  {
    id: 'sleep-timer',
    icon: 'moon',
    group: 'tools',
    label: 'Sleep timer',
    description: 'Pause this video after a chosen number of minutes.',
    zh: { label: '定时停止', description: '按设置的分钟数暂停当前视频，切换视频后自动取消。' },
    permissions: ['player.control'],
  },
  Moon,
  ({ video, signal, current, show }) => {
    const deadline = state<number | undefined>(undefined);
    const failed = state(false);
    let timer: number | undefined;
    let lastMinutes = 30;
    function clear() {
      window.clearTimeout(timer);
      deadline.set(undefined);
    }
    function finish() {
      const end = deadline.get();
      if (end === undefined) return;
      const delay = end - Date.now();
      if (delay > 0) {
        window.clearTimeout(timer);
        timer = window.setTimeout(finish, delay);
        return;
      }
      clear();
      if (!current()) return;
      try {
        if (!video.pause) throw new Error('Playback cannot be paused');
        video.pause();
      } catch {
        failed.set(true);
      }
    }
    function start(minutes: number) {
      failed.set(false);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;
      lastMinutes = minutes;
      deadline.set(Date.now() + minutes * 60000);
      finish();
    }
    signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true });
    document.addEventListener('visibilitychange', finish, { signal });

    function Timer({ t }: Controls) {
      const end = deadline.useValue();
      const error = failed.useValue();
      const [now, setNow] = useState(Date.now);
      const [minutes, setMinutes] = useState(String(lastMinutes));
      useEffect(() => {
        if (end === undefined) return;
        const handle = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(handle);
      }, [end]);
      return (
        <>
          {end !== undefined ? (
            <div className="grid justify-items-center gap-1 rounded-lg bg-accent p-3">
              <span className="text-xs text-muted-foreground">{t('Pause in', '距离暂停')}</span>
              <time className="text-xl font-semibold text-accent-foreground tabular-nums">{remaining(end - now)}</time>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {[15, 30, 60, 90].map((value) => (
                <Button
                  key={value}
                  variant={String(value) === minutes ? 'default' : 'outline'}
                  size="sm"
                  type="button"
                  aria-pressed={String(value) === minutes}
                  onClick={() => setMinutes(String(value))}
                >
                  {value}
                  {t(' min', ' 分')}
                </Button>
              ))}
            </div>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setNow(Date.now());
              start(Number(minutes));
            }}
          >
            <label className="flex flex-1 items-center gap-2">
              <input
                type="number"
                required
                min={1}
                max={1440}
                step={1}
                value={minutes}
                onChange={(event) => setMinutes(event.currentTarget.value)}
                className="fm-input h-9 w-20 rounded-lg border border-input bg-background px-2 text-center tabular-nums"
              />
              {t('Minutes', '分钟')}
            </label>
            <Button type="submit" disabled={!video.pause}>
              <Clock3 size={15} aria-hidden="true" />
              {end !== undefined ? t('Restart', '重新计时') : t('Start', '开始计时')}
            </Button>
          </form>
          {end !== undefined && (
            <Button variant="outline" type="button" onClick={clear}>
              {t('Cancel timer', '取消定时')}
            </Button>
          )}
          {error || !video.pause ? (
            <p role="alert" className="text-xs text-destructive">
              {t('Unable to pause this video.', '无法暂停当前视频。')}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('The timer stops when you switch videos.', '切换视频后自动取消定时。')}
            </p>
          )}
        </>
      );
    }
    return { open: () => show(Timer) };
  },
);

export const pictureInPicture = tool(
  {
    id: 'picture-in-picture',
    icon: 'mini',
    label: 'Picture-in-picture',
    group: 'tools',
    description: 'Pop the video out into a floating browser window or bring it back.',
    zh: { label: '画中画', description: '将视频放入浏览器的画中画窗口，再次点击返回网页。' },
    permissions: ['player.control'],
  },
  PictureInPicture2,
  ({ video, signal, show, current }) => {
    let owned = false;
    let pending = false;
    const leave = () => {
      owned = false;
    };
    const release = () => {
      if (owned && document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => {});
      owned = false;
    };
    video.addEventListener('leavepictureinpicture', leave, { signal });
    signal.addEventListener('abort', release, { once: true });
    function Unavailable({ t }: Controls) {
      return (
        <p role="alert">
          {t(
            'Picture-in-picture is unavailable. Check browser support and try again after playback starts.',
            '画中画暂不可用，请确认浏览器支持此功能并在视频开始播放后重试。',
          )}
        </p>
      );
    }
    async function toggle() {
      if (pending || !current()) return;
      pending = true;
      try {
        if (document.pictureInPictureElement === video) {
          await document.exitPictureInPicture();
          owned = false;
        } else if (
          document.pictureInPictureEnabled &&
          !video.disablePictureInPicture &&
          video.requestPictureInPicture
        ) {
          await video.requestPictureInPicture();
          owned = true;
          if (!current()) release();
        } else show(Unavailable);
      } catch {
        show(Unavailable);
      } finally {
        pending = false;
      }
    }
    return { open: () => void toggle() };
  },
  [{ id: 'toggle', label: 'Toggle picture-in-picture', zh: '开关画中画', run: (c) => c.open() }],
);
