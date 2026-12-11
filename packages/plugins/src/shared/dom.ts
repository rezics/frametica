export function onNextFrame(callback: () => void, signal: AbortSignal) {
  let frame = 0;
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  return () => {
    if (frame || signal.aborted) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      callback();
    });
  };
}

export function isNativeFullscreen(root?: HTMLElement) {
  return Boolean(
    document.fullscreenElement ||
    root?.classList.contains('ytp-fullscreen') ||
    root?.closest('ytd-watch-flexy[fullscreen]'),
  );
}

export function observeDocument(
  callback: () => void,
  signal: AbortSignal,
  attributes = ['class', 'hidden', 'src', 'style'],
) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: attributes,
  });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}

export function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
