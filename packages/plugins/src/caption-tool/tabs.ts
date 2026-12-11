import type { PreferencesService } from '@frametica/contracts';
import { element } from '../shared/dom';

export const subtitleTabStyle = `
  .frametica-subtitle-tablist { display: flex; gap: 8px; padding: 8px 16px; }
  .frametica-subtitle-tablist button {
    height: 32px; min-width: 0; padding: 0 12px; border: 0; border-radius: 8px; cursor: pointer;
    color: var(--yt-spec-text-primary, inherit); background: var(--yt-spec-badge-chip-background, #8882);
    font: inherit; font-size: 14px; font-weight: 500;
  }
  .frametica-subtitle-tablist button[aria-selected="true"] {
    color: var(--yt-spec-base-background, Canvas); background: var(--yt-spec-text-primary, CanvasText);
  }
  [data-frametica-subtitle-open] > #content { position: relative; min-height: min(300px, 55dvh); }
  [data-frametica-subtitle-open] > #content > :not([data-frametica-subtitle-panel]),
  [data-frametica-subtitle-open] > #footer { visibility: hidden; }
  [data-frametica-subtitle-panel] { position: absolute; inset: 0; }
  [data-frametica-subtitle-panel][hidden] { display: none !important; }
`;

export function mountSubtitleTab(
  panel: HTMLElement,
  body: HTMLElement,
  host: HTMLElement,
  settings: PreferencesService,
  render: (active: boolean) => void,
) {
  const nativeBar = panel.querySelector<HTMLElement>('[role="tablist"]:has([role="tab"])');
  const bar = nativeBar ?? element('div');
  let transcriptTab: HTMLButtonElement | undefined;
  if (!nativeBar) {
    bar.className = 'frametica-subtitle-tablist';
    bar.setAttribute('role', 'tablist');
    transcriptTab = element('button');
    transcriptTab.type = 'button';
    transcriptTab.setAttribute('role', 'tab');
    transcriptTab.setAttribute('aria-selected', 'true');
    bar.append(transcriptTab);
    body.before(bar);
  }

  const tab = element('button');
  tab.id = 'frametica-subtitle-tab';
  tab.type = 'button';
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', host.id);
  tab.setAttribute('aria-selected', 'false');
  const shape = element('span');
  const label = element('span');
  shape.append(label);
  tab.append(shape);
  const wrapper = element('div');
  wrapper.setAttribute('role', 'presentation');
  wrapper.append(tab);
  if (nativeBar?.classList.contains('ytChipBarViewModelChipBarScrollContainer')) {
    wrapper.className = 'ytChipBarViewModelChipWrapper';
    tab.className = 'ytChipShapeButtonReset';
    shape.className = 'ytChipShapeChip ytChipShapeInactive ytChipShapeOnlyTextPadding';
    label.className = 'ytChipShapeText';
  }
  bar.append(nativeBar ? wrapper : tab);

  function localize() {
    const { language } = settings.get().appearance;
    if (tab.lang === language) return;
    const chinese = language === 'zh';
    tab.lang = language;
    label.textContent = chinese ? '字幕' : 'Subtitle';
    if (transcriptTab) {
      bar.lang = language;
      bar.setAttribute('aria-label', chinese ? '字幕与文字稿' : 'Subtitles and transcript');
      transcriptTab.textContent = chinese ? '文字稿' : 'Transcript';
    }
  }
  localize();
  const unwatch = settings.watch(localize);
  const events = new AbortController();
  let previous: HTMLElement | null = null;
  const selectedNative = () =>
    [...bar.querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"]')].find((item) => item !== tab);
  const isActive = () => tab.getAttribute('aria-selected') === 'true';

  function setSelected(button: HTMLElement, active: boolean) {
    button.setAttribute('aria-selected', String(active));
    button
      .querySelector('.ytChipShapeChip')
      ?.classList.replace(
        active ? 'ytChipShapeInactive' : 'ytChipShapeActive',
        active ? 'ytChipShapeActive' : 'ytChipShapeInactive',
      );
  }

  function select() {
    if (isActive()) return;
    previous = selectedNative() ?? null;
    if (previous) setSelected(previous, false);
    setSelected(tab, true);
    panel.setAttribute('data-frametica-subtitle-open', '');
    host.hidden = false;
    render(true);
    tab.focus({ preventScroll: true });
  }

  function deselect(update = true) {
    if (!isActive()) return;
    if (previous && bar.contains(previous) && !selectedNative()) setSelected(previous, true);
    previous = null;
    setSelected(tab, false);
    panel.removeAttribute('data-frametica-subtitle-open');
    host.hidden = true;
    if (update) render(false);
  }

  tab.addEventListener('click', select, { signal: events.signal });
  bar.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element && event.target.closest('[role="tab"]');
      if (target && target !== tab) deselect();
    },
    { capture: true, signal: events.signal },
  );
  bar.addEventListener(
    'keydown',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const current = event.target.closest<HTMLElement>('[role="tab"]');
      if (!current) return;
      const tabs = [...bar.querySelectorAll<HTMLElement>('[role="tab"]')];
      const index = tabs.indexOf(current);
      const step = getComputedStyle(bar).direction === 'rtl' ? -1 : 1;
      const next =
        event.key === 'ArrowRight'
          ? tabs[(index + step + tabs.length) % tabs.length]
          : event.key === 'ArrowLeft'
            ? tabs[(index - step + tabs.length) % tabs.length]
            : event.key === 'Home'
              ? tabs[0]
              : event.key === 'End'
                ? tabs.at(-1)
                : undefined;
      if (!next || (nativeBar && current !== tab && next !== tab)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      next.focus();
      next.click();
    },
    { capture: true, signal: events.signal },
  );

  return {
    select,
    deselect: () => deselect(),
    attached: () => panel.contains(tab) && body.parentElement === panel,
    refresh() {
      if (!isActive()) return;
      const selected = selectedNative();
      if (selected) {
        previous = selected;
        setSelected(selected, false);
      }
    },
    dispose() {
      unwatch();
      deselect(false);
      events.abort();
      if (nativeBar) wrapper.remove();
      else bar.remove();
    },
  };
}
