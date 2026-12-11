import type { Appearance, speedPresets } from '@frametica/contracts';
import type { Capability } from '@frametica/core';
import { element } from '../shared/dom';
import { icon } from '../shared/icons';

type Presets = typeof speedPresets extends Capability<infer Value> ? Value : never;

function speedModeButton(direction: 'forward' | 'back') {
  const button = element('button');
  const label = element('span');
  button.type = 'button';
  button.className = 'ytp-button frametica-speed-mode-button';
  button.dataset.direction = direction;
  const arrow = element('span');
  arrow.className = 'frametica-speed-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  if (direction === 'back') button.append(arrow, label);
  else button.append(label, arrow);
  return { button, label };
}

export function createSpeedList(presets: Presets, apply: (speed: number) => void, nativeMode: () => void) {
  const panel = element('div');
  panel.className = 'frametica-speed-list';
  panel.setAttribute('role', 'group');
  const list = element('ul');
  const buttons = new Map<number, { row: HTMLLIElement; select: HTMLButtonElement; remove: HTMLButtonElement }>();
  const more = speedModeButton('forward');
  const back = speedModeButton('back');
  back.button.addEventListener('click', nativeMode);
  const toolbar = element('div');
  toolbar.className = 'frametica-speed-toolbar';
  const form = element('form');
  form.hidden = true;
  const input = element('input');
  input.type = 'number';
  input.step = 'any';
  input.required = true;
  const add = element('button');
  add.className = 'ytp-button frametica-speed-add';
  add.type = 'button';
  add.append(icon('plus', 16));
  form.append(input);
  toolbar.append(add, form);
  const status = element('div');
  status.setAttribute('role', 'status');
  panel.append(back.button, toolbar, list, status);
  let saving = false;
  let activeRate = 1;

  function labelRow(rate: number, select: HTMLButtonElement, remove: HTMLButtonElement) {
    const chinese = panel.lang === 'zh';
    select.setAttribute('aria-label', chinese ? `以 ${rate}× 播放` : `Play at ${rate}×`);
    remove.title = chinese ? `删除 ${rate}×` : `Remove ${rate}×`;
    remove.setAttribute('aria-label', remove.title);
  }

  function setLanguage(language: Appearance['language']) {
    if (panel.lang === language) return;
    const chinese = language === 'zh';
    panel.lang = more.button.lang = language;
    panel.setAttribute('aria-label', chinese ? '高级倍速设置' : 'Advanced playback speed');
    list.setAttribute('aria-label', chinese ? '已保存的倍速' : 'Saved playback speeds');
    more.label.textContent = chinese ? '高级模式' : 'Advanced Mode';
    back.label.textContent = chinese ? '原生模式' : 'Native Mode';
    input.placeholder = chinese ? '如 1.3' : 'e.g. 1.3';
    input.setAttribute('aria-label', chinese ? '新倍速' : 'New playback speed');
    add.title = chinese ? '添加倍速' : 'Add speed';
    add.setAttribute('aria-label', add.title);
    for (const [rate, { select, remove }] of buttons) labelRow(rate, select, remove);
    status.textContent = '';
  }

  function describe(error: unknown, chinese: string) {
    status.textContent =
      panel.lang === 'zh' ? chinese : error instanceof Error ? error.message : 'Could not change playback speed.';
  }

  function dismissEditor() {
    form.hidden = true;
    add.hidden = false;
    input.value = '';
    status.textContent = '';
  }

  async function save(action: () => Promise<void>, success: () => void) {
    if (saving) return;
    saving = true;
    refresh(activeRate);
    try {
      await action();
    } catch (error) {
      describe(error, '无法保存倍速设置。');
      return;
    } finally {
      saving = false;
      refresh(activeRate);
    }
    status.textContent = '';
    success();
  }

  function addRow(rate: number) {
    const row = element('li');
    const select = element('button', `${rate}×`);
    select.type = 'button';
    select.className = 'ytp-button frametica-speed-select';
    select.addEventListener('click', () => {
      try {
        apply(rate);
        status.textContent = '';
      } catch (error) {
        describe(error, '无法切换到此倍速。');
      }
    });
    const remove = element('button');
    remove.type = 'button';
    remove.className = 'ytp-button frametica-speed-remove';
    labelRow(rate, select, remove);
    remove.append(icon('x', 14));
    remove.addEventListener('click', () => {
      const neighbor = row.nextElementSibling ?? row.previousElementSibling;
      void save(
        () => presets.remove(rate),
        () => {
          if (panel.isConnected && !panel.hidden) {
            (neighbor?.querySelector('button') ?? add).focus();
          }
        },
      );
    });
    row.append(select, remove);
    return { row, select, remove };
  }

  add.addEventListener('click', () => {
    status.textContent = '';
    form.hidden = false;
    add.hidden = true;
    input.focus();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      form.requestSubmit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!saving) {
        dismissEditor();
        add.focus();
      }
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const rate = input.valueAsNumber;
    if (!Number.isFinite(rate) || rate <= 0) {
      status.textContent = panel.lang === 'zh' ? '请输入大于零的倍速。' : 'Enter a playback speed greater than zero.';
      return;
    }
    if (presets.list().includes(rate)) {
      status.textContent = panel.lang === 'zh' ? '该倍速已保存。' : 'That speed is already saved.';
      return;
    }
    void save(
      () => presets.add(rate),
      () => {
        if (form.hidden) return;
        dismissEditor();
        if (panel.isConnected && !panel.hidden) buttons.get(rate)?.select.focus();
      },
    );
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
    if (input.readOnly !== saving) input.readOnly = saving;
  }

  return {
    panel,
    more: more.button,
    setLanguage,
    refresh,
    dismissEditor,
    focus() {
      (buttons.get(activeRate)?.select ?? add).focus();
    },
  };
}
