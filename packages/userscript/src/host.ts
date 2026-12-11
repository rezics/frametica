import { managedDownload, userMenu } from '@frametica/contracts';
import { definePlugin, startRuntime } from '@frametica/core';
import { createPreferences } from '@frametica/plugins/preferences';
import type { Preset } from './preset';

declare const GM_getValue: ((key: string) => unknown) | undefined;
declare const GM_setValue: ((key: string, value: unknown) => void) | undefined;
declare const GM_registerMenuCommand: ((label: string, callback: () => void) => number | string) | undefined;
declare const GM_unregisterMenuCommand: ((id: number | string) => void) | undefined;
declare const GM_download:
  | ((options: {
      url: string;
      name: string;
      onload: () => void;
      onerror: () => void;
      ontimeout: () => void;
    }) => unknown)
  | undefined;

function downloadPlugin() {
  return definePlugin({
    id: 'userscript-download',
    provides: [managedDownload],
    activate(ctx) {
      ctx.provide(managedDownload, async (url, filename) => {
        if (typeof GM_download !== 'function') return false;
        const download = GM_download;
        return new Promise<boolean>((resolve) => {
          try {
            download({
              url: url.href,
              name: filename,
              onload: () => resolve(true),
              onerror: () => resolve(false),
              ontimeout: () => resolve(false),
            });
          } catch {
            resolve(false);
          }
        });
      });
    },
  });
}

function menuPlugin() {
  return definePlugin({
    id: 'userscript-menu',
    provides: [userMenu],
    activate(ctx) {
      ctx.provide(userMenu, {
        register(label, callback) {
          const id = typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand(label, callback) : undefined;
          return () => {
            if (id !== undefined && typeof GM_unregisterMenuCommand === 'function') GM_unregisterMenuCommand(id);
          };
        },
      });
    },
  });
}

export async function runUserscript(preset: Preset) {
  if (!document.body)
    await new Promise<void>((resolve) => {
      document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
    });
  const owner = 'data-frametica-active';
  if (document.documentElement.hasAttribute(owner)) return;
  document.documentElement.setAttribute(owner, preset.id);
  const key = `frametica:${preset.id}:settings:v1`;
  let runtime: ReturnType<typeof startRuntime> | undefined;
  try {
    const settings = await createPreferences(
      {
        async read() {
          if (typeof GM_getValue === 'function') return GM_getValue(key);
          const stored = localStorage.getItem(key);
          return stored ? JSON.parse(stored) : undefined;
        },
        async write(value) {
          if (typeof GM_setValue === 'function') GM_setValue(key, value);
          else localStorage.setItem(key, JSON.stringify(value));
        },
      },
      preset.features,
      preset.speedStep,
      (flags) => runtime?.setEnabled(flags),
      preset.showSpeedPanelSetting,
    );
    runtime = startRuntime(
      [menuPlugin(), downloadPlugin(), settings.plugin, ...preset.plugins],
      settings.initiallyDisabled,
    );
  } catch (error) {
    document.documentElement.removeAttribute(owner);
    throw error;
  }
}
