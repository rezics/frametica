import { captionProvider } from '@frametica/contracts';
import type { CaptionCue, Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';

const panelSelector =
  'ytd-engagement-panel-section-list-renderer[target-id="PAmodern_transcript_view"], ' +
  'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"]';

function waitFor<T>(read: () => T | undefined, signal: AbortSignal, timeoutMs: number): Promise<T | undefined> {
  signal.throwIfAborted();
  const current = read();
  if (current !== undefined) return Promise.resolve(current);
  return new Promise((resolve, reject) => {
    function cleanup() {
      observer.disconnect();
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    const observer = new MutationObserver(() => {
      const result = read();
      if (result !== undefined) {
        cleanup();
        resolve(result);
      }
    });
    const timeout = window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, timeoutMs);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['visibility', 'hidden', 'video-id'],
      characterData: true,
    });
    signal.addEventListener('abort', abort, { once: true });
  });
}

function timestamp(text: string) {
  const clock = text.replace(/[\u200e\u200f\u061c]/g, '').trim();
  if (!/^\d+:\d{2}(?::\d{2})?$/.test(clock)) return undefined;
  const parts = clock.split(':').map(Number);
  if (parts.slice(1).some((part) => part > 59)) return undefined;
  return parts.reduce((seconds, part) => seconds * 60 + part, 0) * 1000;
}

function readCues(panel: HTMLElement): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const segment of panel.querySelectorAll<HTMLElement>(
    'ytd-transcript-segment-renderer, transcript-segment-view-model',
  )) {
    const modern = segment.localName === 'transcript-segment-view-model';
    const clock = segment.querySelector(modern ? '.ytwTranscriptSegmentViewModelTimestamp' : '.segment-timestamp');
    const caption = segment.querySelector(modern ? 'span[role="text"], .ytAttributedStringHost' : '.segment-text');
    const text = caption?.textContent?.trim();
    const startMs = timestamp(clock?.textContent ?? '');
    if (text && startMs !== undefined) cues.push({ startMs, text });
  }
  return cues;
}

async function readTranscript(player: Player, signal: AbortSignal) {
  const scope = () => {
    const watch = player.root.closest('ytd-watch-flexy');
    const id = watch?.getAttribute('video-id');
    return id && id !== player.mediaId ? undefined : (watch ?? document);
  };
  function panel() {
    return [...(scope()?.querySelectorAll<HTMLElement>(panelSelector) ?? [])].find(
      (node) =>
        node.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED' ||
        (!node.hasAttribute('visibility') && node.getClientRects().length > 0),
    );
  }

  const openHere = !panel();
  if (openHere) {
    const opener = () =>
      scope()?.querySelector<HTMLButtonElement>('ytd-video-description-transcript-section-renderer button') ??
      undefined;
    if (!opener()?.getClientRects().length)
      scope()?.querySelector<HTMLElement>('#description-inline-expander #expand')?.click();
    const show = await waitFor(opener, signal, 3000);
    if (!show || show.disabled || show.getAttribute('aria-disabled') === 'true') {
      throw new Error('YouTube has no transcript available for this video.');
    }
    signal.throwIfAborted();
    show.click();
  }

  try {
    const cues = await waitFor(
      () => {
        const open = panel();
        if (!open) return undefined;
        const result = readCues(open);
        return result.length ? result : undefined;
      },
      signal,
      9000,
    );
    if (!cues) throw new Error('YouTube did not load the transcript. Try opening it in the video description.');
    const search = panel()?.querySelector<HTMLInputElement>(
      'input[type="search"], input[role="searchbox"], #search-input input',
    );
    if (search?.value.trim()) throw new Error('Clear the YouTube transcript search to view all subtitles.');
    return cues;
  } finally {
    if (openHere) panel()?.querySelector<HTMLElement>('#visibility-button button, button#visibility-button')?.click();
  }
}

export const youtubeCaptions = definePlugin({
  id: 'youtube-captions',
  provides: [captionProvider],
  activate(ctx) {
    ctx.provide(captionProvider, { read: readTranscript });
  },
});
