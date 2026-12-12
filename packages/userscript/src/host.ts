import { managedDownload, scriptInfo, userMenu } from '@frametica/contracts';
import type { ScriptInfo } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { startPlatform } from '@frametica/plugins/registry';
import type { Preset } from './preset';

declare const GM_getValue: ((key: string) => unknown) | undefined;
declare const GM_setValue: ((key: string, value: unknown) => void | Promise<void>) | undefined;
declare const GM_addValueChangeListener:
  | ((
      key: string,
      callback: (key: string, before: unknown, value: unknown, remote: boolean) => void,
    ) => number | string)
  | undefined;
declare const GM_removeValueChangeListener: ((id: number | string) => void) | undefined;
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

function hostPlugin(info: ScriptInfo) {
  return definePlugin({
    id: 'userscript-menu',
    provides: [userMenu, scriptInfo],
    activate(ctx) {
      ctx.provide(scriptInfo, info);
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

function subscribe(key: string, sync: (value: unknown) => Promise<void>) {
  const warn = (error: unknown) => console.warn('[Frametica] Could not synchronize settings', error);
  try {
    if (typeof GM_addValueChangeListener === 'function' && typeof GM_removeValueChangeListener === 'function') {
      const remove = GM_removeValueChangeListener;
      const id = GM_addValueChangeListener(key, (changed, _previous, next, remote) => {
        if (remote && changed === key) void sync(next).catch(warn);
      });
      return () => remove(id);
    }
    if (typeof GM_getValue !== 'function') {
      const listener = (event: StorageEvent) => {
        if (!event.isTrusted || event.storageArea !== localStorage || (event.key !== key && event.key !== null)) return;
        try {
          void sync(JSON.parse(event.newValue ?? 'null')).catch(warn);
        } catch (error) {
          warn(error);
        }
      };
      window.addEventListener('storage', listener);
      return () => window.removeEventListener('storage', listener);
    }
  } catch (error) {
    warn(error);
  }
}

export async function runUserscript(preset: Preset, version: string) {
  if (!document.body)
    await new Promise<void>((resolve) => {
      document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
    });
  const owner = 'data-frametica-active';
  if (document.documentElement.hasAttribute(owner)) return;
  document.documentElement.setAttribute(owner, preset.id);
  document.documentElement.dataset.frameticaVersion = version;
  const key = `frametica:${preset.id}:settings:v1`;
  try {
    let stored: unknown;
    try {
      stored = typeof GM_getValue === 'function' ? GM_getValue(key) : JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch (error) {
      console.warn('[Frametica] Could not read stored settings', error);
    }
    const platform = startPlatform({
      site: preset.id,
      version,
      stored,
      services: [hostPlugin({ site: preset.id, name: preset.name, version }), downloadPlugin(), ...preset.services],
      features: preset.features,
      async write(value) {
        if (typeof GM_setValue === 'function') await GM_setValue(key, value);
        else localStorage.setItem(key, JSON.stringify(value));
      },
    });
    const unsubscribe = subscribe(key, platform.sync);
    return {
      manager: platform.manager,
      prefs: platform.prefs,
      dispose() {
        try {
          unsubscribe?.();
        } finally {
          document.documentElement.removeAttribute(owner);
          delete document.documentElement.dataset.frameticaVersion;
          platform.dispose();
        }
      },
    };
  } catch (error) {
    document.documentElement.removeAttribute(owner);
    delete document.documentElement.dataset.frameticaVersion;
    throw error;
  }
}
