import { element } from './dom';

export function playerTooltip(button: HTMLButtonElement, signal: AbortSignal) {
  const tooltip = element('div');
  tooltip.className = 'ytp-tooltip ytp-bottom frametica-player-tooltip';
  tooltip.dataset.layer = '4';
  tooltip.setAttribute('aria-hidden', 'true');
  const wrapper = element('div');
  wrapper.className = 'ytp-tooltip-text-wrapper';
  const body = element('div');
  body.className = 'ytp-tooltip-bottom-text';
  const text = element('span');
  text.className = 'ytp-tooltip-text';
  body.append(text);
  wrapper.append(body);
  tooltip.append(wrapper);
  let timer = 0;

  function hide() {
    window.clearTimeout(timer);
    tooltip.remove();
  }

  function show() {
    const player = button.closest('#movie_player');
    const label = button.getAttribute('aria-label');
    if (!player || !label) return;
    text.textContent = label;
    player.append(tooltip);
    const bounds = player.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    const progress = player.querySelector('.ytp-progress-bar-container')?.getBoundingClientRect();
    const top = Math.min(anchor.top, progress?.top || anchor.top) - bounds.top - tooltip.offsetHeight - 6;
    const centered = anchor.left - bounds.left + (anchor.width - tooltip.offsetWidth) / 2;
    tooltip.style.top = `${Math.max(0, top)}px`;
    tooltip.style.left = `${Math.max(4, Math.min(centered, bounds.width - tooltip.offsetWidth - 4))}px`;
  }

  button.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType === 'touch') return;
      hide();
      timer = window.setTimeout(show, 350);
    },
    { signal },
  );
  button.addEventListener(
    'focus',
    () => {
      if (button.matches(':focus-visible')) show();
    },
    { signal },
  );
  for (const event of ['pointerleave', 'blur', 'click']) button.addEventListener(event, hide, { signal });
  button.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') hide();
    },
    { signal },
  );
  window.addEventListener('resize', hide, { signal });
  signal.addEventListener('abort', hide, { once: true });
  return hide;
}
