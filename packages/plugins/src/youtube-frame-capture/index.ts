import { frameGallery, players, preferences } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { icon } from '../shared/icons';
import { playerTooltip } from '../shared/youtube-player-tooltip';
import { youtubeControls } from '../youtube-toolbar-slots';

export const youtubeFrameCapture = definePlugin({
  id: 'youtube-frame-capture',
  requires: [frameGallery, players, preferences, youtubeControls],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const gallery = ctx.get(frameGallery);
    const slots = ctx.get(youtubeControls);
    const button = element('button');
    button.type = 'button';
    button.className = 'ytp-button frametica-player-button';
    button.dataset.frameticaCapture = '';
    button.append(icon('camera', 24));
    const hideTooltip = playerTooltip(button, ctx.signal);
    const notice = element('span');
    notice.className = 'frametica-capture-feedback';
    notice.setAttribute('role', 'status');
    const style = element(
      'style',
      `
      #movie_player .frametica-capture-feedback:not(:empty) { position: absolute; right: 16px; bottom: 64px;
        z-index: 75; padding: 8px 12px; border-radius: 8px; color: white; background: #202124; font-size: 13px; }
    `,
    );
    document.head.append(style);
    let pending = false;
    let timer = 0;

    function mount() {
      const player = service.current();
      const group = player && slots.captureGroup(player);
      if (!group || !player) {
        hideTooltip();
        button.remove();
        notice.remove();
        return;
      }
      const { language } = settings.get().appearance;
      if (button.lang !== language) {
        hideTooltip();
        button.lang = notice.lang = language;
        button.setAttribute('aria-label', language === 'zh' ? '视频截图' : 'Capture video frame');
      }
      for (const old of group.querySelectorAll(':scope > [data-frametica-capture]')) {
        if (old !== button) old.remove();
      }
      if (group.firstElementChild !== button) {
        hideTooltip();
        group.prepend(button);
      }
      if (notice.parentElement !== player.root) player.root.append(notice);
      button.disabled = pending || !player.canCapture;
    }

    button.addEventListener(
      'click',
      async (event) => {
        event.stopPropagation();
        const player = service.current();
        if (!player?.canCapture || pending) return;
        pending = button.disabled = true;
        const sameVideo = () => {
          const current = service.current();
          return !ctx.signal.aborted && current?.id === player.id && current.mediaId === player.mediaId;
        };
        try {
          await gallery.capture(player.id);
        } catch (error) {
          if (sameVideo()) {
            notice.textContent =
              settings.get().appearance.language === 'zh'
                ? '无法保存视频截图。'
                : error instanceof Error
                  ? error.message
                  : 'Could not save this frame.';
            window.clearTimeout(timer);
            timer = window.setTimeout(() => {
              notice.textContent = '';
            }, 3500);
          }
        } finally {
          pending = false;
          if (!ctx.signal.aborted) mount();
        }
      },
      { signal: ctx.signal },
    );

    const schedule = onNextFrame(mount, ctx.signal);
    observeDocument(schedule, ctx.signal);
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(settings.watch(schedule));
    ctx.onDispose(() => {
      window.clearTimeout(timer);
      button.remove();
      notice.remove();
      style.remove();
    });
    schedule();
  },
});
