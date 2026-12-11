import type { Player, PlayerService } from '@frametica/contracts';
import { notifications } from '@frametica/core';
import { observeDocument, onNextFrame } from './dom';

// Some players expose transport controls on a custom element, but cannot be drawn to a canvas.
export type PlaybackElement = HTMLElement & Pick<HTMLVideoElement, 'currentTime' | 'playbackRate'>;

interface VideoTarget {
  video: PlaybackElement;
  root: HTMLElement;
  mediaId: string;
  linkAt?: (time: number) => URL;
  setSiteRate?: (rate: number) => void;
}

function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
    return Promise.reject(new Error('No video frame is ready yet.'));
  }
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas rendering is unavailable.');
      context.drawImage(video, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this frame.'));
      }, 'image/png');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'SecurityError') {
        reject(new Error('The browser prevents reading frames from this video.'));
      } else {
        reject(error);
      }
    }
  });
}

export function observePlayer(
  find: () => VideoTarget | undefined,
  signal: AbortSignal,
): PlayerService & { schedule(this: void): void } {
  const changed = notifications();
  const ids = new WeakMap<PlaybackElement, string>();
  let lastId = 0;
  let state: Player | undefined;
  let videoEvents: AbortController | undefined;
  let watchedVideo: PlaybackElement | undefined;

  function read(): Player | undefined {
    const target = find();
    if (!target) return undefined;
    const { video, root, mediaId } = target;
    let id = ids.get(video);
    if (!id) {
      id = `player-${++lastId}`;
      ids.set(video, id);
    }
    return {
      id,
      mediaId,
      root,
      element: video,
      rate: video.playbackRate,
      time: video.currentTime,
      canCapture:
        video instanceof HTMLVideoElement &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0,
      seek(time) {
        video.currentTime = time;
      },
      linkAt: target.linkAt,
      setRate(rate) {
        target.setSiteRate?.(rate);
        if (video.playbackRate !== rate) video.playbackRate = rate;
        schedule();
        return video.playbackRate;
      },
      capture: () =>
        video instanceof HTMLVideoElement
          ? captureFrame(video)
          : Promise.reject(new Error('This player does not expose video frames.')),
    };
  }

  function refresh() {
    const video = find()?.video;
    if (video !== watchedVideo) {
      videoEvents?.abort();
      watchedVideo = video;
      if (video) {
        videoEvents = new AbortController();
        for (const event of ['ratechange', 'loadeddata', 'loadstart', 'emptied', 'resize']) {
          video.addEventListener(event, schedule, { signal: videoEvents.signal });
        }
      }
    }
    const next = read();
    const previous = state;
    state = next;
    if (
      next?.id !== previous?.id ||
      next?.root !== previous?.root ||
      next?.mediaId !== previous?.mediaId ||
      next?.rate !== previous?.rate ||
      next?.canCapture !== previous?.canCapture
    )
      changed.emit();
  }

  const schedule = onNextFrame(refresh, signal);
  observeDocument(schedule, signal);
  document.addEventListener('play', schedule, { capture: true, signal });
  document.addEventListener('loadedmetadata', schedule, { capture: true, signal });
  signal.addEventListener('abort', () => videoEvents?.abort(), { once: true });
  refresh();
  return { current: read, watch: changed.watch, schedule };
}
