import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const resolve = (name) => fileURLToPath(new URL(name, import.meta.url));
const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const field = (parent, name) => parent.getByRole('textbox', { name, exact: true });
const editor = (page) => page.locator('[data-theme-editor]');
const panel = (page) => page.locator('[data-manager]');
const brand = (page) =>
  page.locator('[data-frametica-modal="settings"]').evaluate((host) => host.style.getPropertyValue('--fm-brand'));

test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document') return route.fulfill({ path: resolve('./fixtures/player.html') });
    if (request.url().endsWith('/test-video.webm'))
      return route.fulfill({ path: resolve('./fixtures/test-video.webm') });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.GM_registerMenuCommand = (name, open) => {
      if (name === 'Frametica settings' || name === 'Frametica 设置') window.openManager = open;
      return name;
    };
    window.GM_getValue = (key) => JSON.parse(localStorage.getItem(key) ?? 'null');
    window.GM_setValue = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  });
});

async function open(page) {
  await page.evaluate(() => window.openManager());
  await expect(panel(page)).toBeVisible();
}

async function mount(page, site = 'youtube') {
  const url = {
    youtube: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
    bilibili: 'https://www.bilibili.com/video/BV1xx411c7mD/',
    default: 'https://video.frametica.test/',
  };
  await page.goto(url[site]);
  const name = site === 'default' ? 'frametica' : 'frametica.' + site;
  await page.addScriptTag({ path: resolve('../dist/' + name + '.user.js') });
  await page.waitForFunction(() => typeof window.openManager === 'function');
  await open(page);
}

async function create(page) {
  const manager = panel(page);
  const dialog = editor(page);
  await button(manager, 'Appearance').click();
  await button(manager, 'New theme').click();
  await field(dialog, 'Theme name').fill('Forest');
  await button(dialog, 'Neutral').click();
  await field(dialog, 'Light accent').fill('#147f5a');
  await field(dialog, 'Dark accent').fill('#8ce2ab');
  await button(dialog, 'Create theme').click();
  await expect(dialog).toHaveCount(0);
  await expect(manager.getByRole('status')).toContainText('Theme saved locally');
  await expect(button(manager, 'Forest')).toHaveAttribute('aria-pressed', 'true');
}

test('theme editor previews valid colors and Escape restores unsaved appearance and focus', async ({ page }) => {
  await mount(page);
  const manager = panel(page);
  const dialog = editor(page);
  const dock = page.locator('[data-frametica-tools]');
  await button(manager, 'Appearance').click();
  await button(manager, 'Dark').click();
  await button(manager, 'Compact').click();
  await button(manager, 'New theme').click();
  await expect(field(dialog, 'Theme name')).toBeFocused();
  await expect(manager.locator('.fm-manager')).toHaveCSS('opacity', '0.38');
  await expect(dialog).toHaveCSS('opacity', '1');
  await expect(button(dialog, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(dialog, 'YouTube')).toHaveAttribute('aria-pressed', 'true');
  await expect(field(dialog, 'Dark accent')).toHaveValue('#ff375d');
  await expect(button(dialog, 'Create theme')).toBeDisabled();
  await field(dialog, 'Theme name').fill('Draft');
  await button(dialog, 'Bilibili').click();
  await expect(dock).toHaveAttribute('data-skin', 'bilibili');
  await field(dialog, 'Light accent').fill('14Aa37');
  await expect(dock).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => brand(page)).toBe('#14aa37');
  await field(dialog, 'Light accent').fill('bad color');
  await expect(dialog.getByRole('alert')).toContainText('six-digit');
  await expect(button(dialog, 'Create theme')).toBeDisabled();
  await expect.poll(() => brand(page)).toBe('#14aa37');
  await dialog.getByLabel('Pick light accent', { exact: true }).fill('#234567');
  await expect(field(dialog, 'Light accent')).toHaveValue('#234567');
  await expect(button(dialog, 'Create theme')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(manager, 'New theme')).toBeFocused();
  await expect(manager.locator('.fm-manager')).toHaveCSS('opacity', '1');
  await expect(dock).toHaveAttribute('data-theme', 'dark');
  await expect(dock).toHaveAttribute('data-density', 'compact');
  await expect(dock).toHaveAttribute('data-skin', 'youtube');
  await expect.poll(() => brand(page)).toBe('#ff375d');
  await expect(button(manager, 'Draft')).toHaveCount(0);
  await button(manager, 'Cancel').click();
  await expect(dock).toHaveAttribute('data-theme', 'light');
});

test('personal theme creation persists separately from selection and editing supports rollback', async ({ page }) => {
  const manager = panel(page);
  const dialog = editor(page);
  await mount(page);
  await create(page);
  await button(manager, 'Cancel').click();
  await mount(page);
  await button(manager, 'Appearance').click();
  await expect(button(manager, 'Match site')).toHaveAttribute('aria-pressed', 'true');
  await button(manager, 'Forest').click();
  await button(manager, 'New theme').click();
  await expect(field(dialog, 'Light accent')).toHaveValue('#147f5a');
  await expect(button(dialog, 'Neutral')).toHaveAttribute('aria-pressed', 'true');
  await button(dialog, 'Cancel').click();
  await button(manager, 'Save').click();
  await expect(manager).toHaveCount(0);
  await mount(page);
  await expect.poll(() => brand(page)).toBe('#147f5a');
  await button(manager, 'Themes').click();
  await button(manager, 'Forest').click();
  await button(manager, 'Edit theme').click();
  await expect(button(dialog, 'Save theme')).toBeDisabled();
  await button(dialog, 'YouTube').click();
  await expect(button(dialog, 'Save theme')).toBeEnabled();
  await button(dialog, 'Reset').click();
  await expect(button(dialog, 'Neutral')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(dialog, 'Save theme')).toBeDisabled();
  await field(dialog, 'Theme name').fill('Evergreen');
  await field(dialog, 'Light accent').fill('#1a6848');
  await button(dialog, 'Save theme').click();
  await expect(button(manager, 'Evergreen')).toBeVisible();
  await expect(manager.getByText('v1.0.1')).toBeVisible();
  await expect.poll(() => brand(page)).toBe('#1a6848');
  await button(manager, 'Roll back').click();
  await button(page.getByRole('dialog', { name: 'Evergreen', exact: true }), 'Roll back').click();
  await expect(button(manager, 'Forest')).toBeVisible();
  await expect.poll(() => brand(page)).toBe('#147f5a');
});

test('a theme exports as a single portable source that installs on a different preset', async ({ page }) => {
  await mount(page);
  await create(page);
  const manager = panel(page);
  await button(manager, 'Themes').click();
  await expect(button(manager, 'Export theme')).toBeVisible();
  await expect(button(manager, 'Edit theme')).toHaveCount(0);
  await button(manager, 'Forest').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button(manager, 'Export theme').click()]);
  const buffer = await readFile(await download.path());
  const source = JSON.parse(buffer.toString('utf8'));
  expect(source.schemaVersion).toBe(1);
  expect(['personal', 'official']).not.toContain(source.id);
  expect(source.plugins).toHaveLength(1);
  expect(source.plugins[0].theme).toEqual({ style: 'neutral', accent: '#147f5a', darkAccent: '#8ce2ab' });
  expect(source.plugins[0].commands).toBeUndefined();
  await mount(page, 'default');
  await button(manager, 'Sources').click();
  await manager
    .getByLabel('Open file')
    .setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer });
  await button(manager, 'Add source').click();
  await button(manager, 'Browse Forest').click();
  await button(manager, 'Install').click();
  await button(page.getByRole('dialog', { name: 'Install · Forest' }), 'Install').click();
  await button(manager, 'Apply theme').click();
  await expect.poll(() => brand(page)).toBe('#147f5a');
  await expect(button(manager, 'Edit theme')).toHaveCount(0);
});

test('Chinese editor fits a narrow screen and keeps the draft after a storage error', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 540 });
  await mount(page, 'bilibili');
  const manager = panel(page);
  const dialog = editor(page);
  await button(manager, '设置导航').click();
  await button(manager, '外观与工具栏').click();
  await expect(manager.locator('.fm-site')).toBeHidden();
  await button(manager, '新建主题').click();
  await expect(button(dialog, '哔哩哔哩')).toHaveAttribute('aria-pressed', 'true');
  await field(dialog, '主题名称').fill('海风');
  await field(dialog, '深色强调色').fill('#6abadd');
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.evaluate(() => {
    window.storeValue = window.GM_setValue;
    window.GM_setValue = () => {
      throw new Error('Test write failure');
    };
  });
  await button(dialog, '创建主题').click();
  await expect(dialog.getByRole('alert')).toHaveText('主题保存失败，请重试。');
  await expect(field(dialog, '主题名称')).toHaveValue('海风');
  await expect(field(dialog, '深色强调色')).toHaveValue('#6abadd');
  await page.evaluate(() => {
    window.GM_setValue = window.storeValue;
  });
  await button(dialog, '创建主题').click();
  await expect(button(manager, '海风')).toHaveAttribute('aria-pressed', 'true');
  await button(manager, '保存').click();
  await expect(manager).toHaveCount(0);
});
