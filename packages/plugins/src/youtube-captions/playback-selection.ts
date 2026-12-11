import type { Player } from '@frametica/contracts';
import { captionsAreOff, currentTrack, setPlaybackTrack } from './tracks';
import type { YouTubeCaptionTrack } from './tracks';

function waitFor<T>(read: () => T | undefined, signal: AbortSignal, maximum: number): Promise<T | undefined> {
  if (signal.aborted) return Promise.resolve(undefined);
  const value = read();
  if (value !== undefined) return Promise.resolve(value);
  return new Promise((resolve) => {
    const started = performance.now();
    const timer = window.setInterval(() => {
      const result = read();
      if (result !== undefined || performance.now() - started >= maximum) finish(result);
    }, 40);
    const cancel = () => finish(undefined);
    function finish(result: T | undefined) {
      window.clearInterval(timer);
      signal.removeEventListener('abort', cancel);
      resolve(result);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

const subtitles =
  /^(?:subtitles(?:\/cc)?|closed captions|字幕(?:\/CC)?|Untertitel|sous-titres|subtítulos|sottotitoli)(?:\s*\(\d+\))?$/i;

async function chooseInMenu(
  player: Player,
  popup: () => HTMLElement | undefined,
  track: YouTubeCaptionTrack,
  signal: AbortSignal,
) {
  const gear = player.root.querySelector<HTMLButtonElement>('.ytp-settings-button');
  if (!gear || signal.aborted) return false;
  const visible = () => Boolean(popup()?.getClientRects().length);
  const startedOpen = visible();
  if (!startedOpen) gear.click();
  const findTrack = () =>
    [...(popup()?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])].find(
      (row) => row.getClientRects().length && row.textContent?.trim() === track.label,
    );
  try {
    if (!findTrack()) {
      const subtitleItem = await waitFor(
        () =>
          [...(popup()?.querySelectorAll<HTMLElement>('.ytp-menuitem-label') ?? [])]
            .find((item) => item.getClientRects().length && subtitles.test(item.textContent?.trim() ?? ''))
            ?.closest<HTMLElement>('.ytp-menuitem') ?? undefined,
        signal,
        700,
      );
      if (!subtitleItem) return false;
      subtitleItem.click();
    }
    const choice = await waitFor(findTrack, signal, 750);
    if (!choice || signal.aborted) return false;
    choice.click();
    return true;
  } finally {
    if (!startedOpen && visible()) gear.click();
  }
}

export async function choosePlaybackTrack(
  player: Player,
  popup: () => HTMLElement | undefined,
  track: YouTubeCaptionTrack,
  tracks: readonly YouTubeCaptionTrack[],
  signal: AbortSignal,
) {
  if (signal.aborted) return false;
  if (setPlaybackTrack(track)) {
    const confirmed = await waitFor(
      () => (!captionsAreOff() && currentTrack(tracks)?.id === track.id ? true : undefined),
      signal,
      800,
    );
    if (confirmed) return true;
  }
  return chooseInMenu(player, popup, track, signal);
}
