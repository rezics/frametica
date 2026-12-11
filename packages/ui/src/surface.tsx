import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import css from './frametica.css';
import { SurfaceTooltips } from './shadcn/tooltip';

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
    const theme = themeForPage(preferred.matches);
    if (host.dataset.theme !== theme) host.dataset.theme = theme;
  };
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dark', 'class', 'data-theme'] });
  preferred.addEventListener('change', update);
  update();
  return () => {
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
