import type { ShortcutPreferences, Site, Theme } from '@frametica/contracts';
import { normalizeShortcuts, record } from '../preferences';

export const limits = {
  seek: { min: -3600, max: 3600, step: 0.1 },
  rate: { min: 0.25, max: 4, step: 0.05 },
  volume: { min: -100, max: 100, step: 1 },
};
export interface Command {
  readonly id: string;
  readonly label: string;
  readonly zh?: string;
  readonly action:
    | keyof typeof limits
    | 'copy-time'
    | 'toggle-loop'
    | 'capture'
    | 'mute'
    | 'play-pause'
    | 'picture-in-picture';
  readonly value?: number;
}

export interface Package {
  readonly id: string;
  readonly version: string;
  readonly label: string;
  readonly description: string;
  readonly zh?: { label: string; description: string };
  readonly author: string;
  readonly sites: readonly Site[];
  readonly commands: readonly Command[];
  readonly theme?: Theme;
}

export interface Origin {
  readonly id: string;
  readonly name: string;
  readonly url?: string;
}
export interface Source extends Origin {
  readonly plugins: readonly Package[];
  readonly lastRefresh: number;
  readonly enabled: boolean;
}
export interface CommandSettings {
  readonly options: Readonly<Record<string, number>>;
  readonly shortcuts: ShortcutPreferences;
}
export interface Installation {
  readonly origin: Origin;
  readonly pkg: Package;
  readonly previous?: Package;
  readonly previousConfig?: CommandSettings;
}
export interface Library {
  readonly sources: readonly Source[];
  readonly installations: readonly Installation[];
}

const maxLength = 512 * 1024;
function text(value: unknown, max = 80) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u202a-\u202e\u2066-\u2069]/u.test(value))
    throw new Error('Invalid plugin metadata.');
  return value.trim();
}
function key(value: unknown) {
  const id = text(value, 48);
  if (!/^[a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/.test(id) || id === 'official' || id === 'constructor')
    throw new Error('Invalid or reserved ID: ' + id);
  return id;
}

function items<T extends { id: string }>(value: unknown, parse: (entry: unknown) => T, max: number): T[] {
  if (!Array.isArray(value) || !value.length || value.length > max)
    throw new Error('Expected a non-empty list of up to ' + max + ' items.');
  const result = value.map(parse);
  if (new Set(result.map(({ id }) => id)).size !== result.length) throw new Error('Duplicate ID.');
  return result;
}

// Only closed, user-triggered actions are portable. Do not deserialize functions or raw selectors.
function parseCommand(raw: unknown): Command {
  const item = record(raw);
  const id = key(item.id);
  const label = text(item.label, 48);
  const zh = item.zh === undefined ? undefined : text(item.zh, 48);
  const action = item.action;
  if (action === 'seek' || action === 'rate' || action === 'volume') {
    const { min, max } = limits[action];
    const value = item.value;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
      throw new Error('Invalid value for ' + action);
    return { id, label, zh, action, value };
  }
  if (
    action === 'copy-time' ||
    action === 'toggle-loop' ||
    action === 'capture' ||
    action === 'mute' ||
    action === 'play-pause' ||
    action === 'picture-in-picture'
  )
    return { id, label, zh, action };
  throw new Error('Unknown plugin action.');
}

function parsePackage(raw: unknown): Package {
  const item = record(raw);
  const version = text(item.version);
  const translation = record(item.zh);
  if (['entry', 'script', 'code', 'css', 'javascript'].some((key) => Object.hasOwn(item, key))) {
    throw new Error('Executable plugins and custom stylesheets are not supported.');
  }
  if (!/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(version))
    throw new Error('Expected a stable x.y.z plugin version.');
  if (
    !Array.isArray(item.sites) ||
    !item.sites.length ||
    !item.sites.every((site: unknown) => site === 'default' || site === 'bilibili' || site === 'youtube')
  )
    throw new Error('Invalid target sites.');
  let theme: Theme | undefined;
  if (item.theme !== undefined) {
    const { style, accent, darkAccent } = record(item.theme);
    const color = /^#[a-f0-9]{6}$/i;
    if (
      (style !== 'bilibili' && style !== 'youtube' && style !== 'neutral') ||
      typeof accent !== 'string' ||
      !color.test(accent) ||
      typeof darkAccent !== 'string' ||
      !color.test(darkAccent) ||
      (item.commands !== undefined && (!Array.isArray(item.commands) || item.commands.length))
    )
      throw new Error('Invalid theme plugin.');
    theme = { style, accent, darkAccent };
  }
  return {
    id: key(item.id),
    version,
    label: text(item.label),
    description: text(item.description, 640),
    zh:
      item.zh === undefined
        ? undefined
        : { label: text(translation.label), description: text(translation.description, 640) },
    author: text(item.author),
    sites: [...new Set<Site>(item.sites)],
    commands: theme ? [] : items(item.commands, parseCommand, 12),
    theme,
  };
}

export function personalTheme(label: string, theme: Theme, site: Site, existing?: Package) {
  const randomId = () =>
    'theme-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (value) => value.toString(36)).join('-');
  const revision = existing ? Number(existing.version.split('.')[2]) + 1 : 0;
  return parsePackage({
    id: existing?.id ?? randomId(),
    version: '1.0.' + revision,
    label,
    theme,
    author: 'Local',
    sites: [site],
    description: 'Personal color theme for Frametica.',
    zh: { label, description: '在此脚本上创建的自定义配色主题。' },
  });
}

export function newer(a: string, b: string) {
  const old = b.split('.').map(Number);
  for (const [index, part] of a.split('.').entries()) {
    if (Number(part) !== old[index]) return Number(part) > old[index]!;
  }
  return false;
}

function https(raw: unknown) {
  const url = new URL(text(raw, 2048));
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw new Error('Use an HTTPS URL without credentials or a fragment.');
  return url.href;
}
export const personal = { id: 'personal', name: 'My themes' };
function origin(raw: unknown, installed = false): Origin {
  const { id, name, url } = record(raw);
  const sourceId = key(id);
  if (sourceId === personal.id) {
    if (!installed || url !== undefined) throw new Error('Reserved source ID.');
    return personal;
  }
  return { id: sourceId, name: text(name), url: url === undefined ? undefined : https(url) };
}

export function parseSource(json: string, url?: string): Source {
  if (json.length > maxLength || new TextEncoder().encode(json).length > maxLength)
    throw new Error('Source exceeds 512 KiB.');
  const source = record(JSON.parse(json));
  if (source.schemaVersion !== 1) throw new Error('Expected a Frametica registry with schemaVersion 1.');
  return {
    ...origin({ id: source.id, name: source.name, url }),
    enabled: true,
    lastRefresh: Date.now(),
    plugins: items(source.plugins, parsePackage, 128),
  };
}

export async function loadSource(input: string): Promise<Source> {
  if (input.trimStart().startsWith('{')) return parseSource(input);
  const url = https(input);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    if (!response.ok || !response.body) throw new Error('Could not fetch the registry (HTTP ' + response.status + ').');
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let length = 0;
    let json = '';
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.length;
      if (length > maxLength) {
        controller.abort();
        throw new Error('Source exceeds 512 KiB.');
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
    return parseSource(json + decoder.decode(), url);
  } finally {
    window.clearTimeout(timeout);
  }
}

export function packageId(owner: Origin, pkg: Package) {
  return owner.id + '/' + pkg.id;
}

// Preserve module identity when another tab only changed a setting.
function reuse<T>(current: T | undefined, next: T): T {
  return current && JSON.stringify(current) === JSON.stringify(next) ? current : next;
}

export function readLibrary(raw: unknown, site: Site, report: (message: string) => void, current?: Library): Library {
  const data = record(raw);
  const sources: Source[] = [];
  const installations: Installation[] = [];
  for (const item of Array.isArray(data.sources) ? data.sources : []) {
    try {
      const source = record(item);
      const metadata = origin(source);
      if (sources.some((s) => s.id === metadata.id)) throw new Error('Duplicate source');
      sources.push(
        reuse(
          current?.sources.find((item) => item.id === metadata.id),
          {
            ...metadata,
            plugins: items(source.plugins, parsePackage, 128),
            enabled: source.enabled === true,
            lastRefresh: typeof source.lastRefresh === 'number' ? source.lastRefresh : 0,
          },
        ),
      );
    } catch {
      report('Ignored a damaged source.');
    }
  }
  for (const item of Array.isArray(data.installations) ? data.installations : []) {
    try {
      const entry = record(item);
      const owner = origin(entry.origin, true);
      const pkg = parsePackage(entry.pkg);
      const previous = entry.previous ? parsePackage(entry.previous) : undefined;
      if (
        (owner.id === personal.id && !pkg.theme) ||
        !pkg.sites.includes(site) ||
        (previous && (previous.id !== pkg.id || !previous.sites.includes(site) || !!previous.theme !== !!pkg.theme)) ||
        installations.some((x) => packageId(x.origin, x.pkg) === packageId(owner, pkg))
      )
        throw new Error('Invalid installation');
      const saved = record(entry.previousConfig);
      const options = record(saved.options);
      const previousConfig =
        previous && entry.previousConfig
          ? {
              options: Object.fromEntries(
                previous.commands.flatMap(({ id }) => {
                  const value = options[id];
                  return typeof value === 'number' && Number.isFinite(value) ? [[id, value]] : [];
                }),
              ),
              shortcuts: normalizeShortcuts(saved.shortcuts),
            }
          : undefined;
      const before = current?.installations.find(
        (item) => item.origin.id === owner.id && item.origin.url === owner.url && item.pkg.id === pkg.id,
      );
      installations.push({ origin: owner, pkg: reuse(before?.pkg, pkg), previous, previousConfig });
    } catch {
      report('Ignored a damaged plugin.');
    }
  }
  return { sources, installations };
}
