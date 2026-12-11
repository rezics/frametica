import type { CaptionCue } from '@frametica/contracts';
import { notifications } from '@frametica/core';
import { youtubePageWindow } from '../shared/youtube-page';
import type { YouTubeCaptionTrack } from './tracks';

type CaptionRequest = { video: string; language: string; sourceLanguage?: string; kind: string };

function requestFor(value: string | URL | Request, currentVideo: () => string | undefined): CaptionRequest | undefined {
  try {
    const path = typeof value === 'string' ? value : 'url' in value ? value.url : value.href;
    if (!path.includes('/api/timedtext')) return undefined;
    const url = new URL(path, location.href);
    if (url.origin !== location.origin || url.pathname !== '/api/timedtext') return undefined;
    const video = url.searchParams.get('v');
    const source = url.searchParams.get('lang');
    const translation = url.searchParams.get('tlang');
    const language = translation || source;
    if (!video || video !== currentVideo() || !language) return undefined;
    return {
      video,
      language,
      sourceLanguage: (translation && source) || undefined,
      kind: url.searchParams.get('kind') ?? '',
    };
  } catch {
    return undefined;
  }
}

function key({ language, sourceLanguage, kind }: Omit<CaptionRequest, 'video'>) {
  return `${language}\n${sourceLanguage ?? ''}\n${kind}`;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function jsonCues(source: unknown): CaptionCue[] {
  const events = record(source).events;
  if (!Array.isArray(events)) return [];
  return events.flatMap((item: unknown) => {
    const event = record(item);
    const startMs = event.tStartMs;
    if (typeof startMs !== 'number' || !Number.isSafeInteger(startMs) || !Array.isArray(event.segs)) return [];
    const text = event.segs
      .map((segment: unknown) => {
        const value = record(segment).utf8;
        return typeof value === 'string' ? value : '';
      })
      .join('')
      .trim();
    if (!text) return [];
    return [{ startMs, text, endMs: typeof event.dDurationMs === 'number' ? startMs + event.dDurationMs : undefined }];
  });
}

function xmlCues(source: Document): CaptionCue[] {
  return [...source.querySelectorAll('body > p[t], transcript > text[start]')].flatMap((part) => {
    const paragraph = part.localName === 'p';
    const start = part.getAttribute(paragraph ? 't' : 'start');
    if (start === null) return [];
    const scale = paragraph ? 1 : 1000;
    const startMs = Math.round(Number(start) * scale);
    const duration = Math.round(Number(part.getAttribute(paragraph ? 'd' : 'dur')) * scale);
    const text = part.textContent?.trim();
    if (!text || !Number.isSafeInteger(startMs) || startMs < 0) return [];
    return [{ startMs, text, endMs: duration > 0 ? startMs + duration : undefined }];
  });
}

function decode(source: unknown): CaptionCue[] {
  try {
    if (typeof source !== 'string') return jsonCues(source);
    const trimmed = source.trim();
    if (trimmed.startsWith('<')) return xmlCues(new DOMParser().parseFromString(trimmed, 'application/xml'));
    return trimmed ? jsonCues(JSON.parse(trimmed)) : [];
  } catch {
    return [];
  }
}

export function watchPlaybackCaptions(currentVideo: () => string | undefined, signal: AbortSignal) {
  const page = youtubePageWindow();
  const changes = notifications();
  const cache = new Map<string, CaptionCue[]>();
  let videoInCache: string | undefined;

  function save(request: CaptionRequest, cues: CaptionCue[]) {
    if (!cues.length || signal.aborted || currentVideo() !== request.video) return;
    if (videoInCache !== request.video) {
      cache.clear();
      videoInCache = request.video;
    }
    const id = key(request);
    const previous = cache.get(id) ?? [];
    const signatures = new Set(previous.map((cue) => `${cue.startMs}\n${cue.text}`));
    const added = cues.filter((cue) => {
      const entry = `${cue.startMs}\n${cue.text}`;
      if (signatures.has(entry)) return false;
      signatures.add(entry);
      return true;
    });
    if (!added.length) return;
    cache.set(
      id,
      [...previous, ...added].sort((first, second) => first.startMs - second.startMs),
    );
    changes.emit();
  }

  // Observe the response already used by the player. Requests and page credentials stay with YouTube.
  const nativeFetch = page.fetch;
  const wrappedFetch: typeof nativeFetch = function (this: Window, input, init) {
    const response = nativeFetch.call(this, input, init);
    const request = requestFor(input, currentVideo);
    if (request) {
      void response
        .then(async (data) => {
          if (data.ok && !signal.aborted && requestFor(data.url, currentVideo))
            save(request, decode(await data.clone().text()));
        })
        .catch(() => {
          /* Playback owns the original response. */
        });
    }
    return response;
  };
  const xhr = page.XMLHttpRequest.prototype;
  const nativeOpen = Reflect.get(xhr, 'open') as XMLHttpRequest['open'];
  const opened = new WeakMap<XMLHttpRequest, CaptionRequest>();
  const wrappedOpen: typeof nativeOpen = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...options: unknown[]
  ) {
    Reflect.apply(nativeOpen, this, [method, url, ...options]);
    opened.delete(this);
    const request = requestFor(url, currentVideo);
    if (!request || signal.aborted) return;
    opened.set(this, request);
    try {
      this.addEventListener(
        'load',
        () => {
          if (signal.aborted || opened.get(this) !== request || this.status < 200 || this.status >= 300) return;
          if (this.responseType === 'json') save(request, decode(this.response));
          else if (this.responseType === 'document' && this.responseXML) save(request, xmlCues(this.responseXML));
          else if (this.responseType === 'arraybuffer' && this.response) {
            save(request, decode(new TextDecoder().decode(this.response as ArrayBuffer)));
          } else if (!this.responseType || this.responseType === 'text') save(request, decode(this.responseText));
        },
        { once: true },
      );
    } catch {
      /* The caller still owns the native request. */
    }
  };

  try {
    page.fetch = wrappedFetch;
  } catch {
    /* Some userscript managers isolate this API. */
  }
  try {
    xhr.open = wrappedOpen;
  } catch {
    /* Leave the native transport usable. */
  }
  signal.addEventListener(
    'abort',
    () => {
      try {
        if (page.fetch === wrappedFetch) page.fetch = nativeFetch;
      } catch {
        /* The wrapper is inactive. */
      }
      try {
        if (xhr.open === wrappedOpen) xhr.open = nativeOpen;
      } catch {
        /* The wrapper is inactive. */
      }
      cache.clear();
    },
    { once: true },
  );

  return {
    watch: changes.watch,
    get: (video: string, track: YouTubeCaptionTrack) => (videoInCache === video ? cache.get(key(track)) : undefined),
  };
}
