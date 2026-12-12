import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = {
  schemaVersion: 1,
  id: 'extras',
  name: 'Extra tools',
  plugins: [
    {
      id: 'study',
      version: '1.0.0',
      label: 'Study mode',
      description: 'Control speed and repeat a video.',
      author: 'Frametica test',
      sites: ['default', 'youtube'],
      commands: [
        { id: 'focus', label: 'Study speed', action: 'rate', value: 0.8 },
        { id: 'loop', label: 'Repeat', action: 'toggle-loop' },
      ],
    },
  ],
};

const resolve = (name) => fileURLToPath(new URL(name, import.meta.url));

function button(parent, name) {
  return parent.getByRole('button', { name, exact: true });
}

async function mount(page, site = 'default') {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document') return route.fulfill({ path: resolve('./fixtures/player.html') });
    if (request.url().endsWith('test-video.webm'))
      return route.fulfill({ path: resolve('./fixtures/test-video.webm') });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.GM_registerMenuCommand = (name, open) => {
      if (name === 'Frametica settings') window.openManager = open;
      return name;
    };
  });
  await page.goto(site === 'youtube' ? 'https://www.youtube.com/watch?v=AAAAAAAAAAA' : 'https://frametica.test/');
  await page.addScriptTag({
    path: resolve(site === 'youtube' ? '../dist/frametica.youtube.user.js' : '../dist/frametica.user.js'),
  });
  await page.waitForFunction(() => typeof window.openManager === 'function');
  return openManager(page);
}
async function openManager(page) {
  await page.evaluate(() => window.openManager());
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('a local source is inert until installation, remains optional and can be removed independently', async ({
  page,
}) => {
  const dialog = await mount(page);
  await button(dialog, 'Sources').click();
  const input = dialog.getByLabel('Source URL or JSON');
  await input.fill('{"schemaVersion": 2}');
  await button(dialog, 'Add source').click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await input.fill(JSON.stringify(source));
  await button(dialog, 'Add source').click();
  const toggle = dialog.getByRole('switch', { name: 'Enable Extra tools' });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await button(dialog, 'Plugin library').click();
  await expect(button(dialog, 'Study mode')).toHaveCount(0);
  await button(dialog, 'Sources').click();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await button(dialog, 'Browse Extra tools').click();
  await expect(dialog.getByRole('combobox', { name: 'Source' })).toContainText('Extra tools');
  await expect(button(dialog, 'Playback speed controls')).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('study');
  await button(dialog, 'Study mode').click();
  await expect(dialog.getByLabel('Study speed (×)')).toBeDisabled();
  await expect(dialog.getByText('Custom · Extra tools (extras)', { exact: true })).toBeVisible();
  await expect(button(dialog, 'Playback speed controls')).toHaveCount(0);
  await button(dialog, 'Install').click();
  const confirmation = page.getByRole('dialog', { name: /Install · Study mode/ });
  await expect(confirmation).toContainText('player.control');
  await button(confirmation, 'Cancel').click();
  await expect(button(dialog, 'Install')).toBeVisible();
  await button(dialog, 'Install').click();
  await button(confirmation, 'Install').click();
  await expect(dialog.getByRole('switch', { name: 'Study mode' })).toBeChecked();
  await dialog.getByLabel('Study speed (×)').fill('1.35');
  await button(dialog, 'Save').click();
  await expect(dialog).toBeHidden();
  await button(page, 'Frametica tools').click();
  await button(page, 'Study speed').click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.35);
  await openManager(page);
  await button(dialog, 'Sources').click();
  await button(dialog, 'Remove Extra tools').click();
  await button(page.getByRole('dialog', { name: /Remove source/ }), 'Remove').click();
  await expect(toggle).toHaveCount(0);
  await button(dialog, 'Installed').click();
  await button(dialog, 'Study mode').click();
  await expect(dialog.getByLabel('Study speed (×)')).toHaveValue('1.35');
  await button(dialog, 'Uninstall').click();
  await button(page.getByRole('dialog', { name: 'Study mode', exact: true }), 'Uninstall').click();
  await expect(button(dialog, 'Study mode')).toHaveCount(0);
});

test('the bundled registry file installs localized study commands and Bilibili theme variants', async ({ page }) => {
  const dialog = await mount(page);
  await button(dialog, 'Sources').click();
  await dialog.getByLabel('Open file').setInputFiles(resolve('../registry/index.json'));
  await button(dialog, 'Add source').click();
  await button(dialog, 'Browse Frametica Extras').click();
  for (const name of ['Study shortcuts', 'Sakura']) {
    await button(dialog, name).click();
    await button(dialog, 'Install').click();
    await button(page.getByRole('dialog', { name: 'Install · ' + name }), 'Install').click();
    if (name === 'Study shortcuts') await button(dialog, 'Plugin library').click();
  }
  await button(dialog, 'Apply theme').click();
  await expect(page.locator('[data-frametica-modal="settings"]')).toHaveAttribute('data-skin', 'bilibili');
  await button(dialog, 'Appearance').click();
  await button(dialog, '简体中文').click();
  await button(page, '保存').click();
  await button(page, 'Frametica 工具').click();
  await button(page, '精听倍速').click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 0.8);
  await expect(page.locator('[data-frametica-tools]')).toHaveCSS('--fm-brand', '#e54c87');
});

test('source validation explains invalid input in the selected language without losing the draft', async ({ page }) => {
  const dialog = await mount(page);
  await button(dialog, 'Appearance').click();
  await button(dialog, '简体中文').click();
  const zh = page.getByRole('dialog', { name: 'Frametica 设置' });
  await button(zh, '订阅源').click();
  const input = zh.getByLabel('订阅源地址或 JSON');
  for (const [value, message] of [
    ['http://example.test', 'HTTPS 地址'],
    ['{"id":', 'JSON 格式无效'],
    [JSON.stringify({ ...source, schemaVersion: 9 }), 'schemaVersion 为 1'],
    [JSON.stringify({ ...source, plugins: [{ ...source.plugins[0], script: 'alert()' }] }), '不支持可执行代码'],
    ['https://bad-source.test/index.json', '跨域访问权限'],
  ]) {
    await input.fill(value);
    await button(zh, '添加订阅源').click();
    await expect(zh.getByRole('alert')).toContainText(message);
    await expect(input).toHaveValue(value);
  }
  await input.fill(JSON.stringify(source));
  await button(zh, '添加订阅源').click();
  await expect(button(zh, '浏览 Extra tools')).toBeVisible();
  await expect(input).toHaveValue('');
});

test('a settings backup excludes sources and restores saved fields only after confirmation', async ({ page }) => {
  const dialog = await mount(page);
  const toggle = dialog.getByRole('switch', { name: 'Playback speed' });
  await toggle.click();
  await expect(button(dialog, 'Save')).toBeVisible();
  await toggle.click();
  await expect(button(dialog, 'Save')).toHaveCount(0);
  await button(dialog, 'Backup').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button(dialog, 'Export JSON').click()]);
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.settings.library).toBeUndefined();
  backup.settings.options['playback-speed'].speedStep = 0.6;
  await dialog.getByLabel('Choose backup file').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  const review = page.getByRole('dialog', { name: 'Import settings', exact: true });
  await expect(button(review, 'Cancel')).toBeFocused();
  await button(review, 'Import').click();
  await expect(dialog.getByRole('status')).toHaveText('Done.');
  await button(dialog, 'Installed').click();
  await expect(dialog.getByLabel('Speed step')).toHaveValue('0.6');
  await dialog.getByLabel('Speed step').fill('0.5');
  await expect(button(dialog, 'Save')).toBeVisible();
  await dialog.getByLabel('Speed step').fill('0.6');
  await expect(button(dialog, 'Save')).toHaveCount(0);
  await dialog.getByLabel('Speed step').fill('8');
  await button(dialog, 'Tools').click();
  await button(dialog, 'Save').click();
  await expect(dialog.getByRole('alert')).toContainText('Speed step');
  await button(dialog, 'Cancel').click();
  await openManager(page);
  await expect(dialog.getByLabel('Speed step')).toHaveValue('0.6');
});

test('appearance controls localize the manager and move, reorder and hide quick tools', async ({ page }) => {
  const dialog = await mount(page, 'youtube');
  await button(dialog, 'Appearance').click();
  await button(dialog, 'Left').click();
  await button(dialog, 'Dark').click();
  await button(dialog, 'Compact').click();
  await button(dialog, 'Move up View subtitles').click();
  await dialog.getByRole('switch', { name: 'Show Create share card' }).click();
  await button(dialog, '简体中文').click();
  await button(page, '保存').click();
  const dock = page.locator('[data-frametica-tools]');
  await expect(dock).toHaveAttribute('data-theme', 'dark');
  await expect(dock).toHaveAttribute('data-density', 'compact');
  await expect(dock).toHaveAttribute('data-side', 'left');
  await button(dock, 'Frametica 工具').click();
  const list = dock.locator('.fm-tool-action');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText('字幕');
  await button(dock, 'Frametica 设置').click();
  const chinese = page.getByRole('dialog', { name: 'Frametica 设置' });
  await expect(chinese).toBeVisible();
  await button(chinese, '快捷键').click();
  for (const name of ['提高播放倍速', '降低播放倍速', '视频截图']) {
    await expect(chinese.getByRole('group', { name, exact: true })).toBeVisible();
  }
  await button(chinese, '已安装').click();
  await page.setViewportSize({ width: 360, height: 640 });
  await chinese.getByRole('searchbox').fill('playback-speed');
  await chinese.locator('.fm-result').first().click();
  await expect(button(chinese, '返回列表')).toBeFocused();
  await expect(chinese.locator('.fm-detail').evaluate((node) => node.scrollWidth <= node.clientWidth)).resolves.toBe(
    true,
  );
  await button(chinese, '返回列表').click();
  await expect(chinese.locator('.fm-result').first()).toBeFocused();
  await expect(chinese.getByRole('searchbox')).toBeVisible();
  await button(chinese, '设置导航').click();
  await button(chinese, '订阅源').click();
  await expect(chinese.getByLabel('订阅源地址或 JSON')).toBeVisible();
  await button(chinese, '设置导航').click();
  await page.keyboard.press('Escape');
  await expect(chinese.getByLabel('订阅源地址或 JSON')).toBeVisible();
  await expect(button(chinese, '设置导航')).toBeFocused();
});

test('theme plugins preview against the site, revert on cancel, and persist independently of color mode', async ({
  page,
}) => {
  const dialog = await mount(page, 'youtube');
  const dock = page.locator('[data-frametica-tools]');
  await expect(dock).toHaveAttribute('data-skin', 'youtube');
  await button(dialog, 'Appearance').click();
  await expect(button(dialog, 'Match site')).toHaveAttribute('aria-pressed', 'true');
  await button(dialog, 'Theme library').click();
  await expect(dialog.getByRole('combobox', { name: 'Category' })).toHaveText('Themes');
  await expect(button(dialog, 'Video screenshots')).toHaveCount(0);
  await button(dialog, 'Bilibili').click();
  await button(dialog, 'Install').click();
  await button(page.getByRole('dialog', { name: 'Install · Bilibili' }), 'Install').click();
  await expect(dialog.getByRole('switch')).toHaveCount(0);
  await button(dialog, 'Apply theme').click();
  await expect(dock).toHaveAttribute('data-skin', 'bilibili');
  await button(dialog, 'Cancel').click();
  await expect(dock).toHaveAttribute('data-skin', 'youtube');
  await openManager(page);
  await button(dialog, 'Appearance').click();
  await button(dialog, 'Bilibili').click();
  await button(dialog, 'Dark').click();
  await expect(dock).toHaveAttribute('data-theme', 'dark');
  await button(dialog, 'Save').click();
  await expect(dialog).toBeHidden();
  await expect(dock).toHaveAttribute('data-skin', 'bilibili');
  await openManager(page);
  await button(dialog, 'Appearance').click();
  await expect(button(dialog, 'Bilibili')).toHaveAttribute('aria-pressed', 'true');
  await button(dialog, 'Match site').click();
  await expect(dock).toHaveAttribute('data-skin', 'youtube');
  await expect(dock).toHaveAttribute('data-theme', 'dark');
});

test('a refresh in another tab cannot replace a package after its permission review opens', async ({
  page,
  context,
}) => {
  const dialog = await mount(page);
  const url = 'https://catalog.frametica.test/index.json';
  const serve = (json) => (route) => route.fulfill({ json, headers: { 'Access-Control-Allow-Origin': '*' } });
  await page.route(url, serve(source));
  await button(dialog, 'Sources').click();
  await dialog.getByLabel('Source URL or JSON').fill(url);
  await button(dialog, 'Add source').click();
  await button(dialog, 'Browse Extra tools').click();
  await button(dialog, 'Install').click();
  const review = page.locator('[data-confirm]');
  await expect(review).toContainText('1.0.0');
  await expect(review).not.toContainText('Write to clipboard');
  const other = await context.newPage();
  const remote = await mount(other);
  // A source can even reuse a version number, so matching only by version is insufficient.
  await other.route(
    url,
    serve({
      ...source,
      plugins: source.plugins.map((pkg) => ({
        ...pkg,
        description: 'New command set',
        commands: [{ id: 'copy', label: 'Copy time', action: 'copy-time' }],
      })),
    }),
  );
  await button(remote, 'Sources').click();
  await button(remote, 'Refresh Extra tools').click();
  await expect(remote.getByRole('status')).toContainText('Source refreshed.');
  await expect(page.locator('.fm-detail')).toContainText('New command set');
  await button(review, 'Install').click();
  await expect(dialog.getByRole('alert')).toContainText('changed');
  await expect(dialog.getByRole('switch', { name: 'Study mode' })).toHaveCount(0);
  await button(dialog, 'Install').click();
  await expect(review).toContainText('Write to clipboard');
  await button(review, 'Install').click();
  await expect(dialog.getByRole('switch', { name: 'Study mode' })).toBeChecked();
  await other.close();
});

test('source refresh shows changed permissions before an update and permits rollback', async ({ page }) => {
  const dialog = await mount(page);
  const url = 'https://catalog.frametica.test/index.json';
  let catalog = source;
  await page.route(url, (route) => route.fulfill({ json: catalog, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await button(dialog, 'Sources').click();
  await dialog.getByLabel('Source URL or JSON').fill(url);
  await button(dialog, 'Add source').click();
  await expect(button(dialog, 'Refresh Extra tools')).toBeVisible();
  await button(dialog, 'Plugin library').click();
  await button(dialog, 'Study mode').click();
  await button(dialog, 'Install').click();
  await button(page.getByRole('dialog', { name: /Install · Study mode/ }), 'Install').click();
  await expect(dialog.getByRole('switch', { name: 'Study mode' })).toBeChecked();
  catalog = {
    ...source,
    plugins: source.plugins.map((plugin) => ({
      ...plugin,
      version: '1.1.0',
      commands: [...plugin.commands, { id: 'copy', label: 'Copy timestamp', action: 'copy-time' }],
    })),
  };
  await button(dialog, 'Sources').click();
  await button(dialog, 'Refresh Extra tools').click();
  await expect(dialog.getByRole('status')).toHaveText('Source refreshed.');
  await button(dialog, 'Updates').click();
  await expect(dialog.getByText('v1.0.0')).toBeVisible();
  await button(dialog, 'Update to 1.1.0').click();
  const review = page.getByRole('dialog', { name: /Update · Study mode/ });
  await expect(review).toContainText('Write to clipboard');
  await button(review, 'Update').click();
  await expect(dialog.getByText('No available updates')).toBeVisible();
  await button(dialog, 'Installed').click();
  await button(dialog, 'Study mode').click();
  await expect(dialog.getByText('v1.1.0')).toBeVisible();
  await button(dialog, 'Roll back').click();
  await button(page.getByRole('dialog', { name: 'Study mode', exact: true }), 'Roll back').click();
  await expect(dialog.getByText('v1.0.0')).toBeVisible();
});

test('only Bilibili offers a hideable settings shortcut on a page without video', async ({ page }) => {
  await page.route('**/*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><main>Feed</main>' }),
  );
  await page.addInitScript(() => {
    window.GM_registerMenuCommand = (name, open) => {
      if (name === (location.hostname === 't.bilibili.com' ? 'Frametica 设置' : 'Frametica settings'))
        window.openManager = open;
      return name;
    };
  });
  for (const [url, file] of [
    ['https://frametica.test/', 'frametica'],
    ['https://www.youtube.com/', 'frametica.youtube'],
  ]) {
    await page.goto(url);
    await page.addScriptTag({ path: resolve('../dist/' + file + '.user.js') });
    await page.waitForFunction(() => typeof window.openManager === 'function');
    await expect(page.locator('[data-frametica-tools]')).toHaveCount(0);
  }
  await page.goto('https://t.bilibili.com/');
  await page.addScriptTag({ path: resolve('../dist/frametica.bilibili.user.js') });
  const shortcut = button(page, 'Frametica 设置');
  await expect(button(page, 'Frametica 工具')).toHaveCount(0);
  await shortcut.click();
  const dialog = page.getByRole('dialog', { name: 'Frametica 设置' });
  await button(dialog, '外观与工具栏').click();
  await button(dialog, '隐藏').click();
  await button(dialog, '保存').click();
  await expect(dialog).toBeHidden();
  await expect(shortcut).toHaveCount(0);
  await page.evaluate(() => window.openManager());
  await button(dialog, '外观与工具栏').click();
  await button(dialog, '左侧').click();
  await button(dialog, '保存').click();
  await expect(shortcut).toBeVisible();
  await expect(page.locator('[data-frametica-tools]')).toHaveAttribute('data-side', 'left');
});
