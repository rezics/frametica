import { players, preferences } from '@frametica/contracts';
import type { Feature, FeatureOption, Player, SettingField } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import type { Plugin, PluginContext } from '@frametica/core';

export const main = 'www.bilibili.com';
export const live = 'live.bilibili.com';
export const feeds = ['t.bilibili.com', 'space.bilibili.com'];

export function toggle(label: string, zh: string, value = true) {
  return { type: 'boolean', label, zh, default: value } as const;
}

export function numberField(label: string, zh: string, value: number, min: number, max: number, step = 1) {
  return { type: 'number', label, zh, default: value, min, max, step } as const;
}

export function keywords(label: string, zh: string) {
  return { type: 'text', label, zh, default: '', multiline: true } as const;
}

export function choice(
  label: string,
  zh: string,
  options: readonly [[string, string, string], ...[string, string, string][]],
) {
  return {
    type: 'select',
    label,
    zh,
    default: options[0][0],
    options: options.map(([value, name, chinese]) => ({ value, label: name, zh: chinese })),
  } as const;
}

type Fields = Readonly<Record<string, SettingField>>;
type Values<T extends Fields> = {
  [K in keyof T]: T[K]['type'] extends 'boolean' ? boolean : T[K]['type'] extends 'number' ? number : string;
};

type Enhancement<T extends Fields> = Omit<FeatureOption, 'settings' | 'defaultEnabled'> & {
  settings?: T;
  localized?: boolean;
  requires?: Plugin['requires'];
  activate(this: void, ctx: PluginContext, options: Values<T>, zh: boolean): void;
};

// Keep each feature independent. Replace only its own listeners when its settings change.
export function enhancement<T extends Fields>({
  requires = [],
  localized = false,
  activate,
  ...metadata
}: Enhancement<T>): Feature {
  const { id } = metadata;
  return {
    ...metadata,
    optional: true,
    defaultEnabled: false,
    plugins: [
      definePlugin({
        id,
        requires: [preferences, ...requires],
        activate(ctx) {
          const prefs = ctx.get(preferences);
          let current: AbortController | undefined;
          let previous: string | undefined;
          const apply = () => {
            if (ctx.signal.aborted) return;
            const options = prefs.options(id);
            const zh = prefs.get().appearance.language === 'zh';
            const signature = JSON.stringify([options, localized && zh]);
            if (signature === previous) return;
            current?.abort();
            const scope = new AbortController();
            current = scope;
            previous = signature;
            activate(
              {
                ...ctx,
                signal: scope.signal,
                onDispose: (fn) => scope.signal.addEventListener('abort', fn, { once: true }),
              },
              options as Values<T>,
              zh,
            );
          };
          ctx.onDispose(() => current?.abort());
          apply();
          ctx.onDispose(prefs.watch(apply));
        },
      }),
    ],
  };
}

export function stylesheet(signal: AbortSignal, rules: string) {
  if (!rules.trim()) return;
  const style = document.createElement('style');
  style.textContent = rules;
  document.head.append(style);
  signal.addEventListener('abort', () => style.remove(), { once: true });
}

export function hide(...selectors: (string | false)[]) {
  const active = selectors.filter(Boolean);
  return active.length ? active.join(',') + '{ display:none !important; }' : '';
}

export function videoElement(player: Player) {
  if (player.element instanceof HTMLVideoElement) return player.element;
}

// A single <video> can be reused when changing parts or episodes.
export function watchPlayer(ctx: PluginContext, setup: (player: Player, signal: AbortSignal) => void) {
  const service = ctx.get(players);
  let previous: Player | undefined;
  let scope: AbortController | undefined;
  const sync = () => {
    const next = service.current();
    if (next?.mediaId === previous?.mediaId && next?.id === previous?.id && next?.root === previous?.root) return;
    scope?.abort();
    previous = next;
    if (next) {
      scope = new AbortController();
      setup(next, scope.signal);
    }
  };
  ctx.onDispose(() => scope?.abort());
  ctx.onDispose(service.watch(sync));
  sync();
}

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
