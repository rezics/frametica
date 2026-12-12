import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import css from './frametica.css';
import { SurfaceTooltips } from './shadcn/tooltip';

interface SurfaceAppearance {
  readonly theme: 'system' | 'dark' | 'light';
  readonly density: 'compact' | 'comfortable';
  readonly skin: string;
}

interface Skin {
  readonly style: 'youtube' | 'bilibili' | 'neutral';
  readonly accent: string;
  readonly darkAccent: string;
}

const skins = new Map<string, Skin>();
let appearance: SurfaceAppearance = { theme: 'system', density: 'comfortable', skin: 'auto' };
let platform = 'theme.neutral';
const previews: { skin?: Skin; appearance: SurfaceAppearance }[] = [];

export function registerSkin(id: string, skin: Skin) {
  if (skins.has(id)) throw new Error('Duplicate theme ' + id);
  skins.set(id, skin);
  repaint();
  return () => {
    skins.delete(id);
    repaint();
  };
}

export function setAppearance(next: SurfaceAppearance, defaultTheme: string) {
  platform = defaultTheme;
  appearance = next;
  repaint();
}

export function previewAppearance(skin: Skin | undefined, next: SurfaceAppearance) {
  const session = { skin, appearance: next };
  previews.push(session);
  repaint();
  return () => {
    const index = previews.indexOf(session);
    if (index < 0) return;
    previews.splice(index, 1);
    repaint();
  };
}

// All Frametica surfaces share the same window and the same palette. Observe the page once.
const hosts = new Set<HTMLElement>();
let stopWatching: (() => void) | undefined;

function brightness(color: string): number | undefined {
  const hex = color.trim().replace(/^#([a-f0-9])([a-f0-9])([a-f0-9])$/i, '#$1$1$2$2$3$3');
  const parts = /^#[a-f0-9]{6}$/i.test(hex)
    ? [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
    : /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(hex)?.slice(1).map(Number);
  if (!parts) return undefined;
  return (parts[0]! * 0.2126 + parts[1]! * 0.7152 + parts[2]! * 0.0722) / 255;
}

function pageMode() {
  const page = document.documentElement;
  const body = document.body;
  const explicit = page.dataset.theme ?? body?.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') return explicit;
  if (page.matches('[dark],.dark,.bili-dark') || body?.matches('.bili-dark')) return 'dark';
  if (page.classList.contains('light')) return 'light';
}

function repaint() {
  if (!hosts.size) return;
  const preview = previews.at(-1);
  const active = preview?.appearance ?? appearance;
  const skin = (preview ? preview.skin : skins.get(active.skin)) ?? skins.get(platform);
  const site = platform !== 'theme.neutral';
  const usePage = active.theme === 'system';
  const palette = usePage && site ? getComputedStyle(document.documentElement) : undefined;
  const bg =
    palette &&
    brightness(palette.getPropertyValue(platform === 'theme.bilibili' ? '--bg1' : '--yt-spec-base-background'));
  const colorMode = bg !== undefined ? (bg < 0.5 ? 'dark' : 'light') : undefined;
  const preferredDark = !site && matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = usePage ? (pageMode() ?? colorMode ?? (preferredDark ? 'dark' : 'light')) : active.theme;
  // The page may swap its class before its stylesheet. Never combine dark controls and a stale light background.
  const native = usePage && skin === skins.get(platform) && (!colorMode || colorMode === theme);
  const accent = (theme === 'dark' ? skin?.darkAccent : skin?.accent) ?? '#10a68c';
  const lightness = brightness(accent) ?? 0.5;
  for (const host of hosts) {
    if (host.dataset.theme !== theme) host.dataset.theme = theme;
    if (host.dataset.density !== active.density) host.dataset.density = active.density;
    const style = skin?.style ?? 'neutral';
    if (host.dataset.skin !== style) host.dataset.skin = style;
    host.toggleAttribute('data-native-palette', native);
    host.toggleAttribute('data-pale-brand', lightness > 0.68);
    host.toggleAttribute('data-deep-brand', lightness < 0.3);
    if (host.style.getPropertyValue('--fm-brand') !== accent) host.style.setProperty('--fm-brand', accent);
  }
}

function watchPage() {
  const preferred = matchMedia('(prefers-color-scheme: dark)');
  const observer = new MutationObserver(repaint);
  const options = { attributes: true, attributeFilter: ['dark', 'class', 'data-theme', 'style'] };
  observer.observe(document.documentElement, options);
  if (document.body) observer.observe(document.body, options);
  preferred.addEventListener('change', repaint);
  return () => {
    observer.disconnect();
    preferred.removeEventListener('change', repaint);
  };
}

export function installUiTheme(shadow: ShadowRoot) {
  const host = shadow.host as HTMLElement;
  const style = document.createElement('style');
  style.textContent = css;
  shadow.prepend(style);
  hosts.add(host);
  stopWatching ??= watchPage();
  repaint();
  return () => {
    hosts.delete(host);
    if (!hosts.size) {
      stopWatching?.();
      stopWatching = undefined;
    }
    style.remove();
  };
}

export function createUiSurface(host: HTMLElement) {
  const shadow = host.attachShadow({ mode: 'open' });
  const removeTheme = installUiTheme(shadow);
  const content = document.createElement('div');
  const portal = document.createElement('div');
  shadow.append(content, portal);
  const root = createRoot(content, { onUncaughtError: (error) => console.error('[Frametica] UI error', error) });
  for (const event of ['keydown', 'keyup']) shadow.addEventListener(event, (key) => key.stopPropagation());
  return {
    portal,
    render: (view: ReactNode) => root.render(<SurfaceTooltips portal={portal}>{view}</SurfaceTooltips>),
    dispose() {
      root.unmount();
      removeTheme();
      host.remove();
    },
  };
}
