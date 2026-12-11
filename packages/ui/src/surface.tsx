import { notifications } from '@frametica/core';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import css from './frametica.css';
import { SurfaceTooltips } from './shadcn/tooltip';

interface SurfaceAppearance {
  readonly theme: 'system' | 'dark' | 'light';
  readonly density: 'compact' | 'comfortable';
}

const appearanceChanged = notifications();
let appearance: SurfaceAppearance = { theme: 'system', density: 'comfortable' };

export function setAppearance({ theme, density }: SurfaceAppearance) {
  if (appearance.theme === theme && appearance.density === density) return;
  appearance = { theme, density };
  appearanceChanged.emit();
}

function themeForPage(systemDark: boolean) {
  const page = document.documentElement;
  const explicit = page.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') return explicit;
  if (page.hasAttribute('dark') || page.classList.contains('dark')) return 'dark';
  if (page.classList.contains('light') || location.hostname === 'www.youtube.com') return 'light';
  return systemDark ? 'dark' : 'light';
}

export function installUiTheme(shadow: ShadowRoot) {
  const host = shadow.host as HTMLElement;
  const preferred = matchMedia('(prefers-color-scheme: dark)');
  const style = document.createElement('style');
  style.textContent = css;
  shadow.prepend(style);
  const update = () => {
    const theme = appearance.theme === 'system' ? themeForPage(preferred.matches) : appearance.theme;
    if (host.dataset.theme !== theme) host.dataset.theme = theme;
    if (host.dataset.density !== appearance.density) host.dataset.density = appearance.density;
  };
  const unwatch = appearanceChanged.watch(update);
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dark', 'class', 'data-theme'] });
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
