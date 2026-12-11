import type { speedPresets } from '@frametica/contracts';
import type { Capability } from '@frametica/core';
import { element } from '../shared/dom';
import { icon } from '../shared/icons';

type Presets = typeof speedPresets extends Capability<infer Value> ? Value : never;

export function createSpeedList(presets: Presets, apply: (speed: number) => void, nativeMode: () => void) {
  const panel = element('div');
  panel.className = 'frametica-speed-list';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Advanced playback speed');
  const list = element('ul');
  list.setAttribute('aria-label', 'Saved playback speeds');
  const buttons = new Map<number, { row: HTMLLIElement; select: HTMLButtonElement; remove: HTMLButtonElement }>();
  const back = element('button', '‹ Native Mode');
  back.className = 'ytp-button frametica-speed-native';
  back.type = 'button';
  back.addEventListener('click', nativeMode);
  const form = element('form');
  const input = element('input');
  input.type = 'number';
  input.step = 'any';
  input.required = true;
  input.placeholder = 'Speed';
  input.setAttribute('aria-label', 'New playback speed');
  const add = element('button', 'Add speed');
  add.className = 'ytp-button';
  add.type = 'submit';
  add.prepend(icon('plus', 16));
  form.append(input, add);
  const status = element('div');
  status.setAttribute('role', 'status');
  panel.append(back, list, form, status);
  let saving = false;
  let activeRate = 1;

  function describe(error: unknown) {
    status.textContent = error instanceof Error ? error.message : 'Could not change playback speed.';
  }

  async function save(action: () => Promise<void>, success: () => void) {
    if (saving) return;
    saving = true;
    refresh(activeRate);
    try {
      await action();
      status.textContent = '';
      success();
    } catch (error) {
      describe(error);
    } finally {
      saving = false;
      refresh(activeRate);
    }
  }

  function addRow(rate: number) {
    const row = element('li');
    const select = element('button', `${rate}×`);
    select.type = 'button';
    select.setAttribute('aria-label', `Play at ${rate}×`);
    select.className = 'ytp-button frametica-speed-select';
    select.addEventListener('click', () => {
      try {
        apply(rate);
        status.textContent = '';
      } catch (error) {
        describe(error);
      }
    });
    const remove = element('button');
    remove.type = 'button';
    remove.className = 'ytp-button frametica-speed-remove';
    remove.setAttribute('aria-label', `Remove ${rate}×`);
    remove.title = `Remove ${rate}×`;
    remove.append(icon('x', 14));
    remove.addEventListener('click', () => { void save(() => presets.remove(rate), () => input.focus()); });
    row.append(select, remove);
    return { row, select, remove };
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const rate = input.valueAsNumber;
    if (presets.list().includes(rate)) {
      status.textContent = 'That speed is already saved.';
      return;
    }
    void save(() => presets.add(rate), () => {
      input.value = '';
      const added = buttons.get(rate)?.select;
      added?.focus();
    });
  });
  panel.addEventListener('click', (event) => event.stopPropagation());
  for (const eventName of ['keydown', 'keyup'] as const) {
    panel.addEventListener(eventName, (event) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
    });
  }

  function refresh(rate: number) {
    activeRate = rate;
    const values = presets.list();
    for (const [savedRate, { row }] of buttons) {
      if (values.includes(savedRate)) continue;
      row.remove();
      buttons.delete(savedRate);
    }
    let previous: HTMLElement | undefined;
    for (const savedRate of values) {
      let entry = buttons.get(savedRate);
      if (!entry) {
        entry = addRow(savedRate);
        buttons.set(savedRate, entry);
      }
      const next = previous ? previous.nextElementSibling : list.firstElementChild;
      if (next !== entry.row) list.insertBefore(entry.row, next);
      entry.select.setAttribute('aria-pressed', String(Math.abs(rate - savedRate) < 1e-8));
      if (entry.remove.disabled !== saving) entry.remove.disabled = saving;
      previous = entry.row;
    }
    if (add.disabled !== saving) add.disabled = saving;
  }

  return {
    panel, refresh,
    focus() { (buttons.get(activeRate)?.select ?? input).focus(); },
  };
}
