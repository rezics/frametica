import { captionProvider } from '@frametica/contracts';
import type { CaptionCue, Player } from '@frametica/contracts';
import { capability, definePlugin } from '@frametica/core';

const cueSelector = 'ytd-transcript-segment-renderer, transcript-segment-view-model';
const transcriptIds = new Set(['PAmodern_transcript_view', 'engagement-panel-searchable-transcript']);
const transcriptTab = '[role="tab"][aria-label="Transcript"]';
const timelinePanel = 'engagement-panel-timeline-view-consolidated';

export const youtubeTranscript = capability<{
  current(player: Player, includeInactive?: boolean): HTMLElement | undefined;
  open(player: Player, signal: AbortSignal): Promise<HTMLElement>;
}>('youtube.transcript-panel');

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
      attributeFilter: ['visibility', 'hidden', 'video-id', 'aria-selected'],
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

export function readCues(panel: HTMLElement): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const segment of panel.querySelectorAll<HTMLElement>(cueSelector)) {
    const modern = segment.localName === 'transcript-segment-view-model';
    const clock = segment.querySelector(modern ? '.ytwTranscriptSegmentViewModelTimestamp' : '.segment-timestamp');
    const caption = segment.querySelector(modern ? 'span[role="text"], .ytAttributedStringHost' : '.segment-text');
    const text = caption?.textContent?.trim();
    const startMs = timestamp(clock?.textContent ?? '');
    if (text && startMs !== undefined) cues.push({ startMs, text });
  }
  return cues;
}

function watchScope(player: Player) {
  const watch = player.root.closest('ytd-watch-flexy');
  const id = watch?.getAttribute('video-id');
  return id && id !== player.mediaId ? undefined : (watch ?? document);
}

export function isExpandedPanel(panel: HTMLElement) {
  const visibility = panel.getAttribute('visibility');
  return (
    !panel.hidden &&
    (visibility ? visibility === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED' : !!panel.getClientRects().length)
  );
}

function currentPanel(player: Player, includeInactive = false) {
  const panels = watchScope(player)?.querySelectorAll<HTMLElement>('ytd-engagement-panel-section-list-renderer');
  return Array.from(panels ?? []).find((panel) => {
    if (!isExpandedPanel(panel)) return false;
    if (transcriptIds.has(panel.getAttribute('target-id') ?? '')) return true;
    const tab = panel.querySelector(transcriptTab);
    if (tab) return includeInactive || tab.getAttribute('aria-selected') === 'true';
    const model = panel as HTMLElement & { data?: { identifier?: { tag?: string } } };
    if (includeInactive && model.data?.identifier?.tag === timelinePanel) return true;
    // Combined panels may omit target-id. Their rendered transcript cues identify them across locales.
    return (
      Boolean(panel.querySelector(`${cueSelector}, ytd-transcript-search-panel-renderer`)) ||
      (panel.hasAttribute('is-sync-scroll-panel') &&
        Boolean(panel.querySelector('yt-search-input-view-model textarea')))
    );
  });
}

async function openPanel(player: Player, signal: AbortSignal) {
  const current = currentPanel(player);
  if (current) return current;
  const opener = () =>
    watchScope(player)?.querySelector<HTMLButtonElement>('ytd-video-description-transcript-section-renderer button') ??
    undefined;
  if (!opener()?.getClientRects().length)
    watchScope(player)?.querySelector<HTMLElement>('#description-inline-expander #expand')?.click();
  const show = await waitFor(opener, signal, 3000);
  if (!show || show.disabled || show.getAttribute('aria-disabled') === 'true')
    throw new Error('YouTube has no transcript available for this video.');
  signal.throwIfAborted();
  show.click();
  const panel = await waitFor(() => currentPanel(player), signal, 7000);
  if (!panel) throw new Error('YouTube did not open the transcript. Try Show transcript in the video description.');
  return panel;
}

async function readTranscript(player: Player, signal: AbortSignal) {
  const panel = await openPanel(player, signal);
  const cues = await waitFor(
    () => {
      const result = readCues(panel);
      return result.length ? result : undefined;
    },
    signal,
    9000,
  );
  if (!cues) throw new Error('YouTube did not load the transcript.');
  return cues;
}

export const youtubeCaptions = definePlugin({
  id: 'youtube-captions',
  provides: [captionProvider, youtubeTranscript],
  activate(ctx) {
    ctx.provide(captionProvider, { read: readTranscript });
    ctx.provide(youtubeTranscript, { current: currentPanel, open: openPanel });
  },
});
