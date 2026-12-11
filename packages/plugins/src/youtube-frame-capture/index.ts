import { captureCommand, players } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, observeDocument, onNextFrame } from '../shared/dom';
import { downloadBlob, frameFilename } from '../shared/download';
import { icon } from '../shared/icons';
import { youtubeControls } from '../youtube-toolbar-slots';

export const youtubeFrameCapture = definePlugin({
  id: 'youtube-frame-capture',
  requires: [captureCommand, players, youtubeControls],
  activate(ctx) {
    const service = ctx.get(players);
    const capture = ctx.get(captureCommand);
    const slots = ctx.get(youtubeControls);
    const button = element('button');
    button.type = 'button';
    button.className = 'ytp-button frametica-capture';
    button.dataset.frameticaCapture = '';
    button.setAttribute('aria-label', 'Save video frame');
    button.dataset.tooltipTitle = button.title = 'Save video frame';
    button.append(icon('camera', 24));
    const notice = element('span');
    notice.className = 'frametica-capture-feedback';
    notice.setAttribute('role', 'status');
    const style = element(
      'style',
      `
      #movie_player .frametica-capture { display: inline-grid; place-items: center; flex-shrink: 0; color: #fff; }
      #movie_player .frametica-capture:disabled { opacity: .5; cursor: default; }
      #movie_player .frametica-capture svg { display: block; width: 24px; height: 24px; }
      #movie_player .frametica-capture svg * { fill: none; }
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
        button.remove();
        notice.remove();
        return;
      }
      for (const old of group.querySelectorAll(':scope > [data-frametica-capture]')) {
        if (old !== button) old.remove();
      }
      if (group.firstElementChild !== button) group.prepend(button);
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
          const png = await capture(player.id);
          if (sameVideo()) downloadBlob(png, frameFilename());
        } catch (error) {
          if (sameVideo()) {
            notice.textContent = error instanceof Error ? error.message : 'Could not save this frame.';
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
    ctx.onDispose(() => {
      window.clearTimeout(timer);
      button.remove();
      notice.remove();
      style.remove();
    });
    schedule();
  },
});
