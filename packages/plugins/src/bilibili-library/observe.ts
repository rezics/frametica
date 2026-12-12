import { onNextFrame } from '../shared/dom';

// The tools registry invokes commands synchronously without an event argument.
// Only a trusted click (including keyboard activation) may invoke native account controls.
export function userClick(signal: AbortSignal) {
  let trusted = false;
  document.addEventListener(
    'click',
    (event) => {
      trusted = event.isTrusted;
    },
    { capture: true, signal },
  );
  document.addEventListener(
    'click',
    () => {
      trusted = false;
    },
    { signal },
  );
  return () => trusted && !signal.aborted;
}

// Feed and sidebar cards may arrive late or be recycled by the website.
export function observeCards(
  signal: AbortSignal,
  selector: string,
  attributes: string[],
  sync: (card: HTMLElement) => void,
) {
  const pending = new Set<HTMLElement>();
  const flush = onNextFrame(() => {
    for (const card of pending) if (card.isConnected) sync(card);
    pending.clear();
  }, signal);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target;
      if (target instanceof Element) {
        for (
          let card = target.closest<HTMLElement>(selector);
          card;
          card = card.parentElement?.closest<HTMLElement>(selector) ?? null
        )
          pending.add(card);
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(selector)) pending.add(node);
        if (node.firstElementChild)
          for (const child of node.querySelectorAll<HTMLElement>(selector)) pending.add(child);
      }
    }
    if (pending.size) flush();
  });
  for (const card of document.querySelectorAll<HTMLElement>(selector)) sync(card);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: attributes });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}
