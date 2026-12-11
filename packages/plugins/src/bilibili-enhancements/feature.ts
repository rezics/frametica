export const main = 'www.bilibili.com';
export const live = 'live.bilibili.com';
export const feeds = ['t.bilibili.com', 'space.bilibili.com'];

export {
  choice,
  defineFeature as enhancement,
  hide,
  keywords,
  numberField,
  stylesheet,
  toggle,
  watchPlayer,
  videoElement,
} from '../sdk';

// Bilibili mounts controls after the video. Poll only during startup and stop once applied.
export function whenReady(signal: AbortSignal, check: () => boolean) {
  let delay = 60;
  let timer = 0;
  const stop = () => window.clearTimeout(timer);
  const end = performance.now() + 12_000;
  const attempt = () => {
    if (signal.aborted || check() || performance.now() >= end) {
      signal.removeEventListener('abort', stop);
      return;
    }
    timer = window.setTimeout(attempt, delay);
    delay = Math.min(900, delay * 2);
  };
  signal.addEventListener('abort', stop, { once: true });
  attempt();
}

export function terms(input: string) {
  return input
    .toLowerCase()
    .split(/[\n,，]/)
    .map((word) => word.trim())
    .filter(Boolean);
}
