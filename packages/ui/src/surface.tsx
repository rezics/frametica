import { notifications } from '@frametica/core';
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

const appearanceChanged = notifications();
const skins = new Map<string, Skin>();
let appearance: SurfaceAppearance = { theme: 'system', density: 'comfortable', skin: 'auto' };
let platform = 'theme.neutral';
const previews: { skin?: Skin; appearance: SurfaceAppearance }[] = [];

export function registerSkin(id: string, skin: Skin) {
  if (skins.has(id)) throw new Error('Duplicate theme ' + id);
  skins.set(id, skin);
  appearanceChanged.emit();
  return () => {
    skins.delete(id);
    appearanceChanged.emit();
  };
}

export function setAppearance(next: SurfaceAppearance, defaultTheme: string) {
  platform = defaultTheme;
  appearance = next;
  appearanceChanged.emit();
}

export function previewAppearance(skin: Skin | undefined, next: SurfaceAppearance) {
  const session = { skin, appearance: next };
  previews.push(session);
  appearanceChanged.emit();
  return () => {
    const index = previews.indexOf(session);
    if (index < 0) return;
    previews.splice(index, 1);
    appearanceChanged.emit();
  };
}

function themeForPage(systemDark: boolean) {
  const page = document.documentElement;
  const explicit = page.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') return explicit;
  if (page.hasAttribute('dark') || page.classList.contains('dark') || page.classList.contains('bili-dark'))
    return 'dark';
  if (page.classList.contains('light') || location.hostname === 'www.youtube.com') return 'light';
  if (location.hostname.endsWith('.bilibili.com')) {
    const bg = getComputedStyle(page).getPropertyValue('--bg1').trim();
    return /^#[0-6][0-9a-f]{5}$/i.test(bg) ? 'dark' : 'light';
  }
  return systemDark ? 'dark' : 'light';
}

export function installUiTheme(shadow: ShadowRoot) {
  const host = shadow.host as HTMLElement;
  const preferred = matchMedia('(prefers-color-scheme: dark)');
  const style = document.createElement('style');
  style.textContent = css;
  shadow.prepend(style);
  const update = () => {
    const preview = previews.at(-1);
    const active = preview?.appearance ?? appearance;
    const skin = (preview ? preview.skin : skins.get(active.skin)) ?? skins.get(platform);
    const theme = active.theme === 'system' ? themeForPage(preferred.matches) : active.theme;
    if (host.dataset.theme !== theme) host.dataset.theme = theme;
    if (host.dataset.density !== active.density) host.dataset.density = active.density;
    if (host.dataset.skin !== skin?.style) host.dataset.skin = skin?.style ?? 'neutral';
    const native = skin === skins.get(platform) && active.theme === 'system';
    if (host.hasAttribute('data-native-palette') !== native) host.toggleAttribute('data-native-palette', native);
    const accent = theme === 'dark' ? skin?.darkAccent : skin?.accent;
    if (accent && host.style.getPropertyValue('--fm-brand') !== accent) host.style.setProperty('--fm-brand', accent);
  };
  const unwatch = appearanceChanged.watch(update);
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['dark', 'class', 'data-theme', 'style'],
  });
  preferred.addEventListener('change', update);
  update();
  return () => {
    unwatch();
    observer.disconnect();
    preferred.removeEventListener('change', update);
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
