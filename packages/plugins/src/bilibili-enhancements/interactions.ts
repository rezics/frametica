import { players, playerView, shortcuts } from '@frametica/contracts';
import { onNextFrame } from '../shared/dom';
import { choice, enhancement, live, main, numberField, stylesheet, toggle, videoElement, watchPlayer } from './feature';

const interaction = { group: 'playback', requires: [players], hosts: [main], permissions: ['player.control'] } as const;
const interactive =
  'button, input, textarea, a, [contenteditable], [role="button"], .bpx-player-control-wrap, .bpx-player-sending-area, .bpx-player-dialog-wrap > *';
const clamp = (value: number, max = 1) => Math.min(max, Math.max(0, value));

const pointer = enhancement({
  ...interaction,
  id: 'bilibili-pointer',
  icon: 'mouse',
  label: 'Mouse controls',
  description: 'Customize player wheel volume and double-click behavior.',
  zh: { label: '播放器鼠标操作', description: '调整滚轮音量步长和方向，禁用双击全屏或改为网页全屏。' },
  requires: [players, playerView],
  settings: {
    wheel: choice('Volume wheel', '滚轮音量', [
      ['normal', 'Scroll up to raise volume', '上滚增大音量'],
      ['reverse', 'Scroll up to lower volume', '上滚减小音量'],
      ['page', 'Scroll the page', '仅滚动页面'],
      ['site', 'Site default', '跟随网站'],
    ]),
    step: numberField('Volume step (%)', '音量步长 (%)', 5, 1, 50),
    doubleClick: choice('Double click', '双击行为', [
      ['site', 'Site default', '跟随网站'],
      ['web', 'Toggle web fullscreen', '切换网页全屏'],
      ['disabled', 'Disable fullscreen', '禁用双击全屏'],
    ]),
  },
  activate(ctx, o) {
    const view = ctx.get(playerView);
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      if (o.wheel !== 'site')
        player.root.addEventListener(
          'wheel',
          (e) => {
            if (
              e.ctrlKey ||
              e.metaKey ||
              e.altKey ||
              !e.deltaY ||
              !(e.target instanceof Element) ||
              e.target.closest(interactive)
            )
              return;
            e.stopImmediatePropagation();
            if (o.wheel === 'page') return;
            e.preventDefault();
            const adjustment = (Math.sign(e.deltaY) * (o.wheel === 'reverse' ? 1 : -1) * o.step) / 100;
            video.volume = clamp(video.volume + adjustment);
            if (video.volume > 0) video.muted = false;
          },
          { signal, capture: true, passive: false },
        );
      if (o.doubleClick !== 'site')
        player.root.addEventListener(
          'dblclick',
          (e) => {
            if (!(e.target instanceof Element) || e.target.closest(interactive)) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (o.doubleClick === 'web' && view.mode() !== 'fullscreen')
              view.setWebFullscreen(view.mode() !== 'web-fullscreen');
          },
          { capture: true, signal },
        );
    });
  },
});

const touch = enhancement({
  ...interaction,
  id: 'bilibili-gestures',
  icon: 'touch',
  label: 'Touch gestures',
  description: 'Swipe horizontally to seek or vertically to change volume within the video.',
  zh: { label: '播放器触摸手势', description: '在视频画面上横向滑动快进快退，纵向滑动调节音量。' },
  settings: {
    seek: numberField('Full-width swipe (seconds)', '横滑满屏跨度（秒）', 90, 5, 600, 5),
    volume: toggle('Vertical swipe changes volume', '纵向滑动调节音量'),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      let origin: { x: number; y: number; time: number; volume: number } | undefined;
      let direction: 'horizontal' | 'vertical' | undefined;
      const reset = () => {
        origin = undefined;
        direction = undefined;
      };
      const area =
        player.root.querySelector<HTMLElement>('.bpx-player-video-area, .bilibili-player-video-wrap') ?? video;
      area.addEventListener(
        'touchstart',
        (event) => {
          reset();
          const point = event.touches[0];
          if (
            !point ||
            event.touches.length !== 1 ||
            !(event.target instanceof Element) ||
            event.target.closest(interactive)
          )
            return;
          origin = { x: point.clientX, y: point.clientY, time: video.currentTime, volume: video.volume };
        },
        { signal, passive: true },
      );
      area.addEventListener(
        'touchmove',
        (event) => {
          const point = event.touches[0];
          if (!origin || !point || event.touches.length !== 1) return reset();
          const x = point.clientX - origin.x;
          const y = point.clientY - origin.y;
          if (!direction) {
            if (Math.max(Math.abs(x), Math.abs(y)) < 12) return;
            direction = Math.abs(x) > Math.abs(y) ? 'horizontal' : 'vertical';
          }
          if (direction === 'vertical' && !o.volume) return;
          event.preventDefault();
          if (direction === 'horizontal' && Number.isFinite(video.duration)) {
            player.seek(clamp(origin.time + (x / Math.max(1, area.clientWidth)) * o.seek, video.duration));
          } else if (direction === 'vertical') {
            video.volume = clamp(origin.volume - y / Math.max(1, area.clientHeight));
            if (video.volume > 0) video.muted = false;
          }
        },
        { signal, passive: false },
      );
      area.addEventListener('touchend', reset, { signal });
      area.addEventListener('touchcancel', reset, { signal });
    });
  },
});

const visibility = enhancement({
  ...interaction,
  id: 'bilibili-auto-pause',
  icon: 'pause',
  label: 'Pause when away',
  description: 'Pause playback when the tab or player is hidden. Only resume a video paused by this plugin.',
  zh: { label: '离开时暂停', description: '标签页隐藏或播放器滚出视口时暂停，仅自动恢复被本插件暂停的视频。' },
  settings: {
    background: toggle('Pause in background tabs', '切换到后台时暂停'),
    offscreen: toggle('Pause outside viewport', '播放器滚出视口时暂停', false),
    resume: toggle('Resume on return', '回来时继续播放'),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      let offscreen = false;
      let resume = false;
      const update = () => {
        if (((document.hidden && o.background) || offscreen) && document.pictureInPictureElement !== video) {
          if (!video.paused) {
            resume = true;
            video.pause();
          }
        } else if (resume) {
          resume = false;
          if (o.resume && video.paused && !video.ended)
            void video.play().catch(() => {
              /* Browser requires user activation. */
            });
        }
      };
      if (o.offscreen) {
        const observer = new IntersectionObserver((entries) => {
          const entry = entries.at(-1);
          if (entry && !signal.aborted) {
            offscreen = !entry.isIntersecting;
            update();
          }
        });
        // Mini mode pins the video while the original player root scrolls away.
        observer.observe(video);
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
      }
      document.addEventListener('visibilitychange', update, { signal });
      video.addEventListener('play', update, { signal });
      video.addEventListener('leavepictureinpicture', update, { signal });
      update();
    });
  },
});

const clock = enhancement({
  ...interaction,
  id: 'bilibili-player-clock',
  icon: 'clock',
  localized: true,
  group: 'display',
  hosts: [main, live],
  permissions: ['player.read', 'page.modify'],
  label: 'Player clock',
  description: 'Show local time and remaining viewing time at the current speed.',
  zh: { label: '播放器时钟', description: '在播放器里显示本地时间，并按当前倍速估算剩余观看时间。' },
  settings: {
    remaining: toggle('Show remaining time', '显示剩余时长'),
    onPause: toggle('Only when paused', '仅暂停时显示', false),
  },
  activate(ctx, o, zh) {
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      const display = document.createElement('time');
      display.dataset.frameticaClock = '';
      display.style.cssText =
        'position:absolute;inset-block-start:12px;inset-inline-end:16px;z-index:20;pointer-events:none;padding:3px 8px;background:#101215aa;color:white;border-radius:5px;font:13px/1.5 system-ui;font-variant-numeric:tabular-nums';
      (player.root.querySelector('.bpx-player-video-area, .bilibili-player-video-wrap') ?? player.root).append(display);
      const formatter = new Intl.DateTimeFormat(zh ? 'zh-CN' : 'en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const update = () => {
        display.hidden = o.onPause && !video.paused;
        if (display.hidden) return;
        const minutes = Math.ceil((video.duration - video.currentTime) / video.playbackRate / 60);
        const text =
          formatter.format(new Date()) +
          (o.remaining && Number.isFinite(minutes) && minutes > 0 && !player.mediaId.startsWith('live-')
            ? zh
              ? ' · 剩余 ' + minutes + ' 分钟'
              : ' · ' + minutes + ' min left'
            : '');
        if (display.textContent !== text) display.textContent = text;
      };
      const timer = window.setInterval(update, 5000);
      for (const event of ['ratechange', 'seeked', 'pause', 'play', 'durationchange'])
        video.addEventListener(event, update, { signal });
      signal.addEventListener(
        'abort',
        () => {
          clearInterval(timer);
          display.remove();
        },
        { once: true },
      );
      update();
    });
  },
});

const controls = enhancement({
  ...interaction,
  id: 'bilibili-control-bar',
  icon: 'controls',
  group: 'display',
  permissions: ['page.style'],
  label: 'Player control bar',
  description: 'Keep the controls visible and increase their contrast.',
  zh: { label: '播放控制栏', description: '保持控制栏可见，调整控制栏对比度，按需保留弹幕发送栏。' },
  settings: {
    always: toggle('Always show controls', '保持控制栏可见'),
    background: toggle('High contrast controls', '深色控制栏背景'),
    send: toggle('Keep danmaku input visible', '保持弹幕发送栏可见', false),
  },
  activate({ signal }, o) {
    stylesheet(
      signal,
      [
        o.always &&
          '.bpx-player-container .bpx-player-control-wrap, .bpx-player-container .bpx-player-control-entity {visibility:visible!important;opacity:1!important;transform:none!important;display:block!important;pointer-events:auto!important}',
        o.background && '.bpx-player-control-bottom {background:rgb(0 0 0 / 64%)!important}',
        o.send &&
          '.bpx-player-container .bpx-player-sending-area {display:flex!important;visibility:visible!important;opacity:1!important}',
      ]
        .filter(Boolean)
        .join(''),
    );
  },
});

function episode(step: number) {
  const list = document.querySelector('.video-pod, .multi-page-v1, .base-video-sections-v1');
  if (!list) return;
  const nodes = [...list.querySelectorAll<HTMLElement>('.video-pod__item, .simple-base-item, .cur-list > li')];
  const current = nodes.findIndex(
    (node) =>
      node.matches('.active, .on, .playing, [aria-current="true"]') || node.querySelector('.active, .on, .playing'),
  );
  if (current < 0) return;
  const next = nodes[current + step];
  if (!next) return;
  return next.querySelector<HTMLElement>('a[href], .clickitem, .single-p') ?? next;
}

const episodeKeys = enhancement({
  ...interaction,
  id: 'bilibili-episode-keys',
  icon: 'list',
  label: 'Episode shortcuts',
  zh: { label: '分 P 快捷键', description: '按 Alt + ↑ / ↓ 切换上一个或下一个分 P，可在快捷键设置中修改。' },
  description: 'Use Alt + Up / Down for the previous or next part. Change the bindings in Shortcuts.',
  requires: [shortcuts],
  activate(ctx) {
    const registry = ctx.get(shortcuts);
    for (const step of [-1, 1]) {
      const next = step === 1;
      ctx.onDispose(
        registry.register({
          id: next ? 'bilibili.next-part' : 'bilibili.previous-part',
          label: next ? 'Next video part' : 'Previous video part',
          zh: next ? '下一分 P' : '上一分 P',
          defaults: [next ? 'Alt+arrowdown' : 'Alt+arrowup'],
          when: () => Boolean(episode(step)),
          run: () => episode(step)?.click(),
        }),
      );
    }
  },
});

const dimmer = enhancement({
  ...interaction,
  id: 'bilibili-dim-page',
  icon: 'light',
  group: 'display',
  label: 'Dim during playback',
  description: 'Darken the page around the playing video. Pause or scroll away to restore the page.',
  zh: { label: '播放时自动关灯', description: '播放时调暗画面周围的页面，暂停或滚出播放器时恢复。' },
  permissions: ['player.read', 'page.style'],
  requires: [players, playerView],
  settings: { opacity: numberField('Dim strength (%)', '遮罩深度 (%)', 75, 10, 100, 5) },
  activate(ctx, o) {
    const view = ctx.get(playerView);
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      const shade = document.createElement('div');
      shade.dataset.frameticaDimmer = '';
      shade.setAttribute('aria-hidden', 'true');
      shade.style.cssText =
        'position:fixed;z-index:100010;pointer-events:none;box-shadow:0 0 0 200vmax rgba(0,0,0,' +
        o.opacity / 100 +
        ')';
      shade.hidden = true;
      document.body.append(shade);
      const update = onNextFrame(() => {
        const rect = player.root.getBoundingClientRect();
        const inView =
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom > 0 &&
          rect.top < innerHeight &&
          rect.right > 0 &&
          rect.left < innerWidth;
        shade.hidden =
          !inView || video.paused || video.ended || view.mode() === 'fullscreen' || view.mode() === 'web-fullscreen';
        if (shade.hidden) return;
        Object.assign(shade.style, {
          top: rect.top + 'px',
          left: rect.left + 'px',
          width: rect.width + 'px',
          height: rect.height + 'px',
        });
      }, signal);
      const observer = new ResizeObserver(update);
      observer.observe(player.root);
      const off = view.watch(update);
      for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, update, { signal });
      window.addEventListener('scroll', update, { signal, capture: true, passive: true });
      window.addEventListener('resize', update, { signal });
      signal.addEventListener(
        'abort',
        () => {
          observer.disconnect();
          off();
          shade.remove();
        },
        { once: true },
      );
      update();
    });
  },
});

export const interactionFeatures = [pointer, touch, visibility, clock, controls, episodeKeys, dimmer];
