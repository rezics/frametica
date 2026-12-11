import { openSettings, preferences, userMenu } from '@frametica/contracts';
import type { PreferencesService } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element } from '../shared/dom';

const css = `
  dialog { color-scheme: dark; box-sizing: border-box; width: min(25rem, calc(100% - 2rem));
    border: 1px solid #54575d; border-radius: 12px; padding: 18px; color: #f1f3f4; background: #202124;
    font: 14px/1.45 system-ui, sans-serif; }
  dialog::backdrop { background: #0008; }
  h2 { margin: 0 0 14px; font-size: 18px; }
  label { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 7px 0; }
  input[type=number] { width: 5em; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
  button { font: inherit; color: inherit; background: #393d44; border: 1px solid #656a73;
    border-radius: 6px; padding: 5px 12px; cursor: pointer; }
  button[type=submit] { color: #102b49; background: #a8c7fa; border-color: #a8c7fa; }
  :focus-visible { outline: 2px solid #a8c7fa; outline-offset: 2px; }
  .error { color: #f6aea9; margin: 0; }
`;

function createPanel(settings: PreferencesService) {
  const host = element('div');
  host.dataset.frameticaSettings = '';
  const root = host.attachShadow({ mode: 'open' });
  const dialog = element('dialog');
  const title = element('h2', 'Frametica settings');
  title.id = 'frametica-settings-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const form = element('form');
  const step = element('input');
  step.type = 'number';
  step.min = '0.05';
  step.max = '1';
  step.step = '0.01';
  step.required = true;
  const stepLabel = element('label', 'Speed step');
  stepLabel.append(step);
  if (!settings.showSpeedPanelSetting) form.append(stepLabel);
  const mode = element('select');
  const native = element('option', 'YouTube native');
  native.value = 'native';
  const advanced = element('option', 'Advanced');
  advanced.value = 'advanced';
  mode.append(native, advanced);
  if (settings.showSpeedPanelSetting) {
    const modeLabel = element('label', 'Default playback speed panel');
    modeLabel.append(mode);
    form.append(modeLabel);
  }
  const features = settings.features.map(({ id, label }) => {
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    const row = element('label', label);
    row.append(checkbox);
    form.append(row);
    return { id, checkbox };
  });
  const error = element('p');
  error.className = 'error';
  error.setAttribute('role', 'alert');
  const actions = element('div');
  actions.className = 'actions';
  const cancel = element('button', 'Cancel');
  cancel.type = 'button';
  const save = element('button', 'Save');
  save.type = 'submit';
  actions.append(cancel, save);
  form.append(error, actions);
  dialog.append(title, form);
  root.append(element('style', css), dialog);
  root.addEventListener('keydown', (event) => event.stopPropagation());
  root.addEventListener('keyup', (event) => event.stopPropagation());

  cancel.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    error.textContent = '';
    try {
      await settings.update({
        ...(settings.showSpeedPanelSetting ? { speedPanel: mode.value === 'advanced' ? 'advanced' : 'native' }
          : { speedStep: step.valueAsNumber }),
        enabled: Object.fromEntries(features.map(({ id, checkbox }) => [id, checkbox.checked])),
      });
      dialog.close();
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : 'Could not save settings.';
    } finally {
      save.disabled = false;
    }
  });
  dialog.addEventListener('close', () => { if (!dialog.open) host.remove(); });

  return {
    open() {
      if (dialog.open) return;
      const saved = settings.get();
      step.value = String(saved.speedStep);
      mode.value = saved.speedPanel;
      for (const { id, checkbox } of features) checkbox.checked = Boolean(saved.enabled[id]);
      error.textContent = '';
      document.body.append(host);
      dialog.showModal();
    },
    dispose() {
      if (dialog.open) dialog.close();
      host.remove();
    },
  };
}

export const settingsPanel = definePlugin({
  id: 'settings-panel',
  requires: [preferences, userMenu],
  provides: [openSettings],
  activate(ctx) {
    const panel = createPanel(ctx.get(preferences));
    ctx.onDispose(panel.dispose);
    ctx.onDispose(ctx.get(userMenu).register('Frametica settings', panel.open));
    ctx.provide(openSettings, panel.open);
  },
});
