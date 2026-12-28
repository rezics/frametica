declare const unsafeWindow: (Window & typeof globalThis) | undefined;

export function youtubePageWindow() {
  return typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
}

export function youtubeShortId() {
  return /^\/shorts\/([\w-]{11})\/?$/.exec(location.pathname)?.[1];
}

export function embeddedYouTubeData<T>(
  source: string,
  field: 'ytInitialData' | 'ytInitialPlayerResponse',
): T | undefined {
  const assignment = new RegExp(`(?:\\b${field}|\\["${field}"\\])\\s*=\\s*\\{`).exec(source);
  if (!assignment) return undefined;
  const start = assignment.index + assignment[0].length - 1;
  let depth = 0;
  let quoted = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quoted && char === '\\') {
      index += 1;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === '{') depth += 1;
    if (char === '}' && --depth === 0) {
      try {
        return JSON.parse(source.slice(start, index + 1)) as T;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}
