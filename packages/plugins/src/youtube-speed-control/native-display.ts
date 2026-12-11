const titleSelector = '.ytp-panel-header .ytp-panel-title';
const speedText = /^\d+(?:[.,]\d+)?\s*[x×]$/i;
const format = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
  useGrouping: false,
});

function text(node: Element, value: string) {
  if (node.textContent?.trim() !== value) node.textContent = value;
}

function attribute(node: Element, key: string, value: string | null) {
  if (node.getAttribute(key) === value) return;
  if (value === null) node.removeAttribute(key);
  else node.setAttribute(key, value);
}

export function createNativeSpeedDisplay() {
  let menuLabel = 'Playback speed';
  let range: { node: HTMLInputElement; min: string | null; max: string | null; step: string | null } | undefined;
  let row: { node: HTMLElement; original: string; written: string } | undefined;

  function releaseRange() {
    if (!range) return;
    for (const key of ['min', 'max', 'step'] as const) attribute(range.node, key, range[key]);
    range = undefined;
  }

  function releaseRow() {
    if (row && row.node.textContent === row.written) text(row.node, row.original);
    row = undefined;
  }

  function syncRange(node: HTMLInputElement, rate: number, formatted: string) {
    if (range?.node !== node) {
      releaseRange();
      range = { node, min: node.getAttribute('min'), max: node.getAttribute('max'), step: node.getAttribute('step') };
    }
    const minimum = Number(range.min ?? '0');
    const maximum = Number(range.max ?? '100');
    const nativeStep = Number(range.step ?? '1');
    const increments = (rate - minimum) / nativeStep;
    const inStep = !Number.isFinite(increments) || Math.abs(increments - Math.round(increments)) < 0.000001;
    attribute(node, 'min', rate < minimum ? String(rate) : range.min);
    attribute(node, 'max', rate > maximum ? String(rate) : range.max);
    attribute(node, 'step', inStep ? range.step : 'any');
    if (node.valueAsNumber !== rate) node.value = String(rate);
    attribute(node, 'aria-valuenow', String(rate));
    attribute(node, 'aria-valuetext', formatted);
  }

  return {
    isEntry(entry: Element) {
      return entry.querySelector('.ytp-menuitem-label')?.textContent?.trim() === menuLabel;
    },
    learn(shell: HTMLElement) {
      menuLabel = shell.querySelector(titleSelector)?.textContent?.trim() || menuLabel;
    },
    syncPane(pane: HTMLElement, rate: number) {
      const formatted = format.format(rate);
      const slider = pane.querySelector<HTMLInputElement>('input[type="range"]');
      if (slider) {
        syncRange(slider, rate, formatted);
        const indicator = pane.querySelector('.ytp-speedslider-text');
        if (indicator) text(indicator, `${formatted}x`);
        const headline = [...pane.querySelectorAll('span')].find(
          (label) =>
            label.childElementCount === 0 &&
            speedText.test(label.textContent?.trim() ?? '') &&
            !label.closest('button'),
        );
        if (headline) text(headline, `${formatted}x`);
      } else {
        for (const option of pane.querySelectorAll<HTMLElement>('[role="menuitemradio"]')) {
          const label = option.querySelector('.ytp-menuitem-label')?.textContent?.trim() ?? '';
          const value = /^(?:normal|1\s*[x×])$/i.test(label)
            ? 1
            : Number(label.replace(',', '.').replace(/[x×]$/i, ''));
          if (Number.isFinite(value)) attribute(option, 'aria-checked', String(value === rate));
        }
      }
    },
    syncSummary(popup: HTMLElement, rate: number) {
      const entry = [...popup.querySelectorAll<HTMLElement>('.ytp-menuitem')].find(
        (item) => item.querySelector('.ytp-menuitem-label')?.textContent?.trim() === menuLabel,
      );
      const node = entry?.querySelector<HTMLElement>('.ytp-menuitem-content');
      if (!node) return;
      if (row?.node !== node) releaseRow();
      const displayed = node.textContent?.trim() ?? '';
      const original = row && displayed === row.written ? row.original : displayed;
      const numeric = Number(original.replace(',', '.').replace(/\s*[x×]$/i, ''));
      const actual = rate === 1 && original && !Number.isFinite(numeric) ? original : `${Number(rate.toFixed(6))}×`;
      if (actual !== displayed) text(node, actual);
      row = { node, original, written: actual };
    },
    releaseRange,
    releaseRow,
  };
}
