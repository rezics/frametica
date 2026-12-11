import type { CaptionCue, Player } from '@frametica/contracts';
import { Search } from 'lucide-react';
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
  active: visible,
  showLiveCaption,
  emptyMessage,
  chinese = false,
}: {
  player: Player;
  cues: readonly CaptionCue[] | undefined;
  active: boolean;
  showLiveCaption: boolean;
  emptyMessage?: string;
  chinese?: boolean;
}) {
  const [current, setCurrent] = useState<CaptionCue>();
  const [onscreen, setOnscreen] = useState('');
  const [search, setSearch] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const query = search.trim().toLocaleLowerCase();
  const results = useMemo(
    () => (query ? cues?.filter(({ text }) => text.toLocaleLowerCase().includes(query)) : cues),
    [cues, query],
  );

  useEffect(() => {
    if (!visible) return;
    const video = player.element;
    const updateTime = () =>
      setCurrent(
        cues && 'currentTime' in video && typeof video.currentTime === 'number'
          ? cueAt(cues, video.currentTime * 1000)
          : undefined,
      );
    const events = new AbortController();
    for (const event of ['timeupdate', 'seeking', 'seeked'])
      video.addEventListener(event, updateTime, { signal: events.signal });
    updateTime();
    return () => events.abort();
  }, [cues, player, visible]);

  useEffect(() => {
    if (!visible || !showLiveCaption || cues?.length) return;
    const updateText = () => {
      const segments = player.root.querySelectorAll('.ytp-caption-segment');
      setOnscreen(
        [...segments]
          .map((segment) => segment.textContent?.trim())
          .filter(Boolean)
          .join(' '),
      );
    };
    const observer = new MutationObserver(updateText);
    observer.observe(player.root, { subtree: true, childList: true, characterData: true });
    updateText();
    return () => observer.disconnect();
  }, [player, visible, showLiveCaption, cues]);

  useEffect(() => {
    const container = list.current;
    const row = container?.querySelector('[aria-current="true"]');
    if (!visible || query || !container?.clientHeight || !row) return;
    const viewport = container.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    if (bounds.top < viewport.top || bounds.bottom > viewport.bottom) {
      container.scrollTop += bounds.top - viewport.top - (viewport.height - bounds.height) / 2;
    }
  }, [current, query, visible]);
  return (
    <>
      <label className="flex h-8 shrink-0 items-center gap-2 rounded-full bg-muted px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label={chinese ? '搜索字幕' : 'Search subtitles'}
          placeholder={chinese ? '搜索字幕' : 'Search subtitles'}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      </label>
      {results?.length ? (
        <ol
          ref={list}
          aria-label={chinese ? '字幕列表' : 'Subtitle cues'}
          className="min-h-0 flex-1 overflow-auto overscroll-contain"
        >
          {results.map((cue, index) => (
            <li key={`${cue.startMs}-${index}`}>
              <button
                type="button"
                aria-current={cue === current ? 'true' : undefined}
                className="grid w-full cursor-pointer grid-cols-[auto_1fr] items-start gap-2.5 rounded-lg px-2 py-2 text-start hover:bg-muted aria-[current=true]:bg-muted aria-[current=true]:font-medium"
                onClick={() => player.seek(cue.startMs / 1000)}
              >
                <time className="min-w-10 rounded-full bg-muted px-1.5 text-center text-xs leading-5 font-medium text-muted-foreground tabular-nums">
                  {formatTime(cue.startMs)}
                </time>
                <span>{cue.text}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : query && cues?.length ? (
        <p className="px-2 py-2 text-muted-foreground">{chinese ? '没有匹配的字幕。' : 'No matching subtitles.'}</p>
      ) : (
        <p className="px-2 py-2 text-muted-foreground empty:hidden">{showLiveCaption ? onscreen : emptyMessage}</p>
      )}
    </>
  );
}
