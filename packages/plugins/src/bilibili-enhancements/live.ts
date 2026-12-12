import { players, playerView } from '@frametica/contracts';
import { pageWindow } from '../bilibili-player/media';
import {
  enhancement,
  hide,
  live,
  numberField,
  stylesheet,
  toggle,
  videoElement,
  watchPlayer,
  whenReady,
} from './feature';

const room = { group: 'live', hosts: [live] } as const;
const cleaner = enhancement({
  ...room,
  id: 'bilibili-live-clean',
  icon: 'clean',
  label: 'Simplify live rooms',
  description: 'Hide gift effects, system messages and visual clutter in the chat and player.',
  zh: { label: '简化直播间', description: '分别隐藏礼物区、聊天区通知、身份装饰、排行榜和活动推广。' },
  permissions: ['page.style'],
  settings: {
    gifts: toggle('Hide gift bar and effects', '隐藏礼物栏与礼物特效'),
    messages: toggle('Hide gift and welcome messages', '隐藏礼物、欢迎与系统消息'),
    badges: toggle('Hide chat badges and levels', '隐藏聊天徽章和等级'),
    ranking: toggle('Hide ranking panels', '隐藏排行榜'),
    events: toggle('Hide events and promotions', '隐藏活动与推广'),
    assistant: toggle('Hide character widget', '隐藏看板娘'),
    comments: toggle('Hide scrolling messages', '隐藏飘屏弹幕', false),
  },
  activate({ signal }, o) {
    stylesheet(
      signal,
      hide(
        o.gifts &&
          '#gift-control-vm, .gift-control-section, .gift-panel, .web-live-player-gift-icon-wrap, .gift-effect-ctnr, .gift-effect, .gift-animation',
        o.messages &&
          '.chat-item.gift-item,.chat-item.guard-buy,.welcome-msg,.welcome-guard,.system-msg,.announcement-wrapper,.chat-item.important-prompt-item,.chat-item.convention-msg,.chat-popups-section,.penury-gift-msg',
        o.badges &&
          '.chat-item :is(.fans-medal-item-ctnr, .vip-icon, .wealth-medal-ctnr, .user-level-icon, .guard-icon, .title-label, .rank-icon)',
        o.ranking && '.live-room-app .rank-list-section, .chat-item.top3-notice',
        o.events &&
          '.activity-pushing-out, .activity-welcome-section, .chaos-pk, .awesome-pk-box, #chat-draw-area-vm, .z-section-blocks .flip-view',
        o.assistant && '.live-haruna-ctnr',
        o.comments && '.danmaku-item-container, .web-live-danmaku, .danmaku-item-wrap',
      ),
    );
  },
});

const backgroundVolume = enhancement({
  ...room,
  id: 'bilibili-live-volume',
  icon: 'volume',
  label: 'Background room volume',
  description: 'Reduce the volume in background tabs and restore the original level on return.',
  zh: { label: '直播前后台音量', description: '标签页切到后台时降低直播音量，回到前台时恢复。' },
  permissions: ['player.control'],
  requires: [players],
  settings: {
    percent: numberField('Background volume (% of foreground)', '后台音量（前台音量的百分比）', 20, 0, 100, 5),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (player, signal) => {
      const video = videoElement(player);
      if (!video) return;
      let previous: number | undefined;
      let reduced: number | undefined;
      const restore = () => {
        if (previous !== undefined && video.volume === reduced) video.volume = previous;
        previous = undefined;
      };
      const update = () => {
        if (!document.hidden || document.pictureInPictureElement === video) return restore();
        if (previous !== undefined) return;
        previous = video.volume;
        video.volume = (previous * o.percent) / 100;
        reduced = video.volume;
      };
      document.addEventListener('visibilitychange', update, { signal });
      video.addEventListener('enterpictureinpicture', update, { signal });
      video.addEventListener('leavepictureinpicture', update, { signal });
      signal.addEventListener('abort', restore, { once: true });
      update();
    });
  },
});

interface LivePlayer {
  getPlayerInfo?(): { quality?: unknown; qualityCandidates?: readonly { qn?: string | number; disabled?: boolean }[] };
  switchQuality?(quality: string | number): unknown;
}

const defaultView = enhancement({
  ...room,
  id: 'bilibili-live-defaults',
  icon: 'sliders',
  label: 'Live player defaults',
  description: 'Open live rooms in web fullscreen and pick the highest quality offered by the player.',
  zh: { label: '直播默认模式与画质', description: '打开直播间时切换到网页全屏，或从播放器提供的画质中选择最高档。' },
  permissions: ['player.control'],
  requires: [players, playerView],
  settings: {
    quality: toggle('Select highest available quality', '自动切换最高可用画质'),
    fullscreen: toggle('Open in web fullscreen', '默认网页全屏', false),
  },
  activate(ctx, o) {
    watchPlayer(ctx, (_player, signal) => {
      if (o.fullscreen) ctx.get(playerView).setWebFullscreen(true);
      if (o.quality)
        whenReady(signal, () => {
          const livePlayer = (pageWindow() as { livePlayer?: LivePlayer }).livePlayer;
          if (!livePlayer?.getPlayerInfo || !livePlayer.switchQuality) return false;
          try {
            const info = livePlayer.getPlayerInfo();
            const quality = info?.qualityCandidates?.find((item) => !item.disabled && Number(item.qn) > 0)?.qn;
            if (quality === undefined) return false;
            if (String(quality) !== String(info.quality)) {
              void Promise.resolve(livePlayer.switchQuality(quality)).catch((error: unknown) =>
                console.warn('[Frametica] Could not set live quality', error),
              );
            }
            return true;
          } catch {
            return false;
          }
        });
    });
  },
});

const homepage = enhancement({
  ...room,
  id: 'bilibili-live-home',
  icon: 'mute',
  label: 'Quiet live homepage',
  description: 'Mute or pause previews on the live homepage without changing room playback.',
  zh: { label: '直播首页静音', description: '静音或暂停直播首页的预览，进入直播间后不再干预播放。' },
  permissions: ['player.control'],
  settings: { pause: toggle('Pause previews', '同时暂停预览', false) },
  activate({ signal }, o) {
    const apply = (video: Element | null) => {
      if (location.pathname !== '/' || !(video instanceof HTMLVideoElement)) return;
      video.muted = true;
      if (o.pause) video.pause();
    };
    document.querySelectorAll('video').forEach(apply);
    document.addEventListener(
      'play',
      (e) => {
        if (e.target instanceof HTMLVideoElement) apply(e.target);
      },
      { capture: true, signal },
    );
  },
});

export const liveFeatures = [cleaner, backgroundVolume, defaultView, homepage];
