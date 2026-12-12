import { players, playerView, preferences, speedLimits } from '@frametica/contracts';
import { choice, enhancement, main, numberField, toggle, videoElement, watchPlayer, whenReady } from './feature';

const playback = { group: 'playback', hosts: [main], requires: [players], permissions: ['player.control'] } as const;
const memoryKey = 'frametica:bilibili:speeds';
function readMemory() {
  const memory = new Map<string, number>();
  try {
    const records: unknown = JSON.parse(localStorage.getItem(memoryKey) ?? '[]');
    if (Array.isArray(records)) {
      for (const pair of records.slice(-100)) {
        if (!Array.isArray(pair)) continue;
        const [id, rate] = pair;
        if (typeof id === 'string' && typeof rate === 'number' && rate >= speedLimits.min && rate <= speedLimits.max)
          memory.set(id, rate);
      }
    }
  } catch {
    // Storage can be blocked or cleared while the tab is open.
  }
  return memory;
}

const memoryId = 'bilibili-speed-memory';
const speedMemory = enhancement({
  ...playback,
  id: memoryId,
  icon: 'history',
  label: 'Remember playback speed',
  description: 'Restore the last rate, use a fixed rate or remember the last 100 videos on this device.',
  zh: { label: '记忆倍速', description: '跨分 P 恢复上次倍速、固定使用某个倍速，或在本机分别记住最近 100 个视频。' },
  settings: {
    mode: choice('Restore mode', '记忆方式', [
      ['last', 'Last used speed', '上次使用的倍速'],
      ['fixed', 'Fixed speed', '固定倍速'],
      ['video', 'Per video', '按视频记忆'],
    ]),
    rate: numberField('Default speed', '默认倍速', 1, speedLimits.min, speedLimits.max, 0.05),
  },
  activate(ctx, options) {
    const prefs = ctx.get(preferences);
    watchPlayer(ctx, (player, signal) => {
      const video = player.element;
      const rateNow = () => ctx.get(players).current()?.rate;
      const key = player.mediaId.replace(/-p\d+$/, '');
      let saved = options.mode === 'video' ? (readMemory().get(key) ?? options.rate) : options.rate;
      const restore = () => {
        if (rateNow() !== saved) player.setRate(saved);
      };
      const onReady = () => {
        restore();
        if (options.mode === 'fixed') return;
        let pending = 0;
        video.addEventListener(
          'ratechange',
          () => {
            const rate = rateNow();
            clearTimeout(pending);
            if (
              rate === undefined ||
              rate === saved ||
              !Number.isFinite(rate) ||
              rate < speedLimits.min ||
              rate > speedLimits.max
            )
              return;
            pending = window.setTimeout(() => {
              if (
                rateNow() !== rate ||
                (video instanceof HTMLVideoElement && video.readyState < HTMLMediaElement.HAVE_METADATA)
              )
                return;
              if (options.mode === 'last') {
                void prefs
                  .setOptions(memoryId, { rate })
                  .catch((error: unknown) => console.warn('[Frametica] Could not save playback speed', error));
              } else {
                const memory = readMemory();
                memory.delete(key);
                memory.set(key, rate);
                try {
                  localStorage.setItem(memoryKey, JSON.stringify([...memory].slice(-100)));
                  saved = rate;
                } catch (error) {
                  console.warn('[Frametica] Could not save video speed', error);
                }
              }
            }, 400);
          },
          { signal },
        );
        signal.addEventListener('abort', () => clearTimeout(pending), { once: true });
      };
      if (!(video instanceof HTMLVideoElement) || video.readyState >= HTMLMediaElement.HAVE_METADATA) onReady();
      else video.addEventListener('loadedmetadata', onReady, { once: true, signal });
    });
  },
});

// Bilibili's native menu uses quality IDs rather than pixel heights.
const heights: Record<number, number> = {
  6: 240,
  16: 360,
  32: 480,
  64: 720,
  74: 720,
  80: 1080,
  112: 1080,
  116: 1080,
  120: 2160,
  125: 2160,
  126: 2160,
  127: 4320,
};

function selectQuality(root: HTMLElement, ceiling: number) {
  const choices = root.querySelectorAll<HTMLElement>(
    '.bpx-player-ctrl-quality [data-value], .bpx-player-ctrl-quality-menu-item, .bilibili-player-btn-quality [data-value], .squirtle-video-quality [data-value]',
  );
  const available = [];
  for (const item of choices) {
    if (
      item.matches('[disabled],[aria-disabled="true"],.disabled,.locked,[data-disabled="true"]') ||
      item.querySelector('[class*="vip"],[class*="lock"],[class*="pay"]') ||
      /会员|登录|付费|试看|VIP/i.test(item.textContent)
    )
      continue;
    const id = Number(item.dataset.value ?? item.dataset.quality);
    const height = heights[id] ?? Number(item.textContent.match(/(\d{3,4})\s*p/i)?.[1]);
    if (!height || height > ceiling) continue;
    available.push({ item, height, id });
  }
  const best = available.sort((a, b) => b.height - a.height || b.id - a.id)[0];
  if (!best) return false;
  if (!best.item.matches('[aria-selected="true"], .bui-select-item-active, .active, .selected')) best.item.click();
  return true;
}

const quality = enhancement({
  ...playback,
  id: 'bilibili-quality',
  icon: 'hd',
  label: 'Default video quality',
  description: 'Select an available quality from the native player menu once per video. Skip locked choices.',
  zh: {
    label: '默认视频画质',
    description: '每次切换视频时从播放器菜单选择不超过上限的最高可用画质，跳过付费或锁定选项。',
  },
  settings: {
    limit: choice('Maximum resolution', '画质上限', [
      ['4320', 'Highest available', '最高可用画质'],
      ['2160', '4K', '4K'],
      ['1080', '1080p', '1080P'],
      ['720', '720p', '720P'],
      ['480', '480p', '480P'],
      ['360', '360p', '360P'],
    ]),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (player, signal) => {
      whenReady(signal, () => selectQuality(player.root, Number(o.limit)));
    });
  },
});

const defaults = enhancement({
  ...playback,
  id: 'bilibili-playback-defaults',
  icon: 'sliders',
  label: 'Playback on open',
  description: 'Choose whether to start, pause or reset position when a video opens.',
  zh: {
    label: '打开视频时的播放行为',
    description: '选择打开视频时暂停或播放，可忽略历史进度。带时间戳的链接保留指定位置。',
  },
  settings: {
    action: choice('On open', '播放方式', [
      ['pause', 'Pause', '暂停'],
      ['play', 'Play when allowed', '尝试自动播放'],
      ['site', 'Site default', '跟随网站'],
    ]),
    restart: toggle('Start from the beginning', '从头开始播放', false),
    volume: numberField('Initial volume (%) · −1 keeps current', '初始音量 (%)，−1 保持原值', -1, -1, 100),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      const init = () => {
        if (o.restart && !new URL(location.href).searchParams.has('t') && !location.hash.includes('t=')) player.seek(0);
        if (o.volume >= 0) video.volume = o.volume / 100;
        if (o.action === 'pause') {
          if (video.autoplay) {
            video.autoplay = false;
            signal.addEventListener(
              'abort',
              () => {
                video.autoplay = true;
              },
              { once: true },
            );
          }
          video.pause();
        } else if (o.action === 'play' && video.paused) {
          void video.play().catch(() => {
            /* A user gesture may still be required. */
          });
        }
      };
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) init();
      else video.addEventListener('loadedmetadata', init, { signal, once: true });
    });
  },
});

function applyNextMode(mode: string) {
  const list = document.querySelector('.video-pod, .multi-page-v1, .base-video-sections-v1');
  const counter = list
    ?.querySelector('.amt, .cur-page, .section-header__count')
    ?.textContent.match(/(\d+)\s*\/\s*(\d+)/);
  const isSeries = counter
    ? Number(counter[1]) < Number(counter[2])
    : location.pathname.startsWith('/bangumi/') ||
      Boolean(list?.querySelector('.multip, .episode-list, .video-pod__list, .cur-list'));
  const shouldPlay = mode === 'on' || (mode === 'parts' && isSeries);
  const control = document.querySelector<HTMLElement>(
    '.video-pod .auto-play .switch-btn, .recommend-list-v1 .switch-btn, .multi-page-v1 .switch-btn, .base-video-sections-v1 .switch-btn, .auto-play [role="switch"]',
  );
  if (control && !control.matches('[aria-disabled="true"],.disabled')) {
    const input = control.querySelector('input[type=checkbox]');
    const active =
      input instanceof HTMLInputElement
        ? input.checked
        : control.matches('[aria-checked="true"],.on,.active,.switch-on');
    if (active !== shouldPlay) control.click();
    return true;
  }
  const radio = document.querySelector<HTMLInputElement>(
    `.bpx-player-ctrl-setting-handoff input[type="radio"][value="${shouldPlay ? '0' : '2'}"]`,
  );
  if (!radio || radio.disabled) return false;
  if (!radio.checked) radio.click();
  return true;
}

const continuous = enhancement({
  ...playback,
  id: 'bilibili-auto-next',
  icon: 'next',
  label: 'Play next video',
  description: 'Manage Bilibili’s auto-next switch independently of initial playback.',
  zh: { label: '自动连播', description: '在每个视频开始时设置站内连播开关，可仅在分 P、合集和番剧中启用。' },
  settings: {
    mode: choice('Play next', '连播范围', [
      ['parts', 'Parts and episodes', '分 P、合集及番剧'],
      ['off', 'Never', '关闭连播'],
      ['on', 'Including recommendations', '包含推荐视频'],
    ]),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (_player, signal) => whenReady(signal, () => applyNextMode(o.mode)));
  },
});

const view = enhancement({
  ...playback,
  id: 'bilibili-default-view',
  icon: 'screen',
  label: 'Default player mode',
  description: 'Open videos in wide or web fullscreen mode and optionally scroll to the player.',
  zh: { label: '默认播放器模式', description: '打开视频时进入宽屏或网页全屏，可自动将播放器移到视口顶部。' },
  requires: [players, playerView],
  settings: {
    mode: choice('Player mode', '默认模式', [
      ['wide', 'Wide', '宽屏'],
      ['web', 'Web fullscreen', '网页全屏'],
      ['site', 'Site default', '跟随网站'],
    ]),
    scroll: toggle('Scroll to video', '自动定位播放器', false),
  },
  activate(ctx, o) {
    const viewService = ctx.get(playerView);
    watchPlayer(ctx, (player, signal) => {
      if (o.mode === 'wide')
        whenReady(signal, () => {
          if (viewService.mode() !== 'normal') return true;
          const button = player.root.querySelector<HTMLElement>(
            '.bpx-player-ctrl-wide, .bilibili-player-video-btn-widescreen',
          );
          if (!button) return false;
          button.click();
          return true;
        });
      if (o.mode === 'web' && viewService.mode() !== 'fullscreen' && viewService.mode() !== 'web-fullscreen') {
        viewService.setWebFullscreen(true);
        signal.addEventListener(
          'abort',
          () => {
            if (player.root.hasAttribute('data-frametica-web-fullscreen')) viewService.setWebFullscreen(false);
          },
          { once: true },
        );
      }
      if (o.scroll && o.mode !== 'web') player.root.scrollIntoView({ block: 'start' });
    });
  },
});

export const playbackFeatures = [speedMemory, quality, defaults, continuous, view];
