import { managedDownload, scriptInfo, userMenu } from '@frametica/contracts';
import type { ScriptInfo } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { startPlatform } from '@frametica/plugins/registry';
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
    return startPlatform({
      site: preset.id,
      version,
      stored,
      services: [hostPlugin({ site: preset.id, name: preset.name, version }), downloadPlugin(), ...preset.services],
      features: preset.features,
      async write(value) {
        if (typeof GM_setValue === 'function') GM_setValue(key, value);
        else localStorage.setItem(key, JSON.stringify(value));
      },
    });
  } catch (error) {
    document.documentElement.removeAttribute(owner);
    delete document.documentElement.dataset.frameticaVersion;
    throw error;
  }
}
