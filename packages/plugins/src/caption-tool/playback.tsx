import type { CaptionCue, Player } from '@frametica/contracts';
import { useEffect, useMemo, useRef, useState } from 'react';

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  const unit = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours ? `${hours}:${unit(minutes)}:${unit(seconds % 60)}` : `${minutes}:${unit(seconds % 60)}`;
}

function cueAt(cues: readonly CaptionCue[], time: number) {
  for (let index = cues.length - 1; index >= 0; index--) {
    const cue = cues[index]!;
    if (cue.startMs > time) continue;
    const end = cue.endMs ?? cues[index + 1]?.startMs ?? cue.startMs + 3000;
    if (time < end) return cue;
    break;
  }
  return undefined;
}

export function PlaybackTranscript({
  player,
  cues,
  nativeQuery,
}: {
  player: Player;
  cues: readonly CaptionCue[] | undefined;
  nativeQuery: string | undefined;
}) {
  const [active, setActive] = useState<CaptionCue>();
  const [onscreen, setOnscreen] = useState('');
  const [localQuery, setLocalQuery] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const query = (nativeQuery ?? localQuery).trim().toLocaleLowerCase();
  const results = useMemo(
    () => (query ? cues?.filter(({ text }) => text.toLocaleLowerCase().includes(query)) : cues),
    [cues, query],
  );

  useEffect(() => {
    const root = player.root;
    const video = root.querySelector<HTMLVideoElement>('video.html5-main-video, video');
    const updateTime = () => setActive(cues && video ? cueAt(cues, video.currentTime * 1000) : undefined);
    const updateText = () => {
      const segments = root.querySelectorAll('.ytp-caption-segment');
      setOnscreen(
        [...segments]
          .map((segment) => segment.textContent?.trim())
          .filter(Boolean)
          .join(' '),
      );
    };
    const observer = new MutationObserver(updateText);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    const events = new AbortController();
    for (const event of ['timeupdate', 'seeking', 'seeked'])
      video?.addEventListener(event, updateTime, { signal: events.signal });
    updateTime();
    updateText();
    return () => {
      observer.disconnect();
      events.abort();
    };
  }, [player, cues]);

  function syncScroll() {
    const container = list.current;
    const row = container?.querySelector('[aria-current="true"]');
    if (query || !container?.clientHeight || !row) return;
    const viewport = container.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    if (bounds.top < viewport.top || bounds.bottom > viewport.bottom) {
      container.scrollTop += bounds.top - viewport.top - (viewport.height - bounds.height) / 2;
    }
  }

  useEffect(syncScroll, [active, query]);
  if (!cues?.length && !onscreen) return null;
  return (
    <details className="mt-2 border-t border-border text-sm" onToggle={syncScroll}>
      <summary className="cursor-pointer py-2">
        Playback subtitles
        {(onscreen || active) && <span className="block text-muted-foreground">{onscreen || active?.text}</span>}
      </summary>
      {nativeQuery === undefined && !!cues?.length && (
        <input
          type="search"
          aria-label="Search playback subtitles"
          placeholder="Search playback subtitles"
          className="mb-2 h-8 w-full rounded-full bg-muted px-3"
          value={localQuery}
          onChange={(event) => setLocalQuery(event.currentTarget.value)}
        />
      )}
      {results?.length ? (
        <ol
          ref={list}
          data-frametica-transcript-alternate
          aria-label="Selected subtitle track"
          className="max-h-48 overflow-auto overscroll-contain"
        >
          {results.map((cue, index) => (
            <li key={`${cue.startMs}-${index}`}>
              <button
                type="button"
                aria-current={cue === active ? 'true' : undefined}
                className="grid w-full grid-cols-[auto_1fr] items-start gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-muted aria-[current=true]:bg-muted"
                onClick={() => player.seek(cue.startMs / 1000)}
              >
                <time className="rounded-full bg-muted px-2 text-xs leading-5 tabular-nums">
                  {formatTime(cue.startMs)}
                </time>
                <span>{cue.text}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : query && cues?.length ? (
        <p className="pb-2 text-muted-foreground">No matching playback subtitles.</p>
      ) : null}
    </details>
  );
}
