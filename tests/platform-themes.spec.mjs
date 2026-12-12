import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

async function open(page, site, initial = {}) {
  const script = fileURLToPath(new URL('../dist/frametica.' + site + '.user.js', import.meta.url));
  const url = site === 'bilibili' ? 'https://www.bilibili.com/' : 'https://www.youtube.com/watch?v=AAAAAAAAAAA';
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><main></main>' })
      : route.abort(),
  );
  await page.goto(url);
  await page.evaluate((stored) => {
    window.GM_getValue = () => stored;
    window.GM_setValue = () => {};
    window.GM_registerMenuCommand = (name, open) => {
      window.showFrametica = open;
      return name;
    };
  }, initial);
  await page.addScriptTag({ path: script });
  await page.waitForFunction(() => !!window.showFrametica);
  await page.evaluate(() => window.showFrametica());
  const modal = page.locator('[data-frametica-modal="settings"]');
  await expect(modal.getByRole('dialog')).toBeVisible();
  return modal;
}

test('Bilibili takes typography, background and control colors from the current page', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const host = await open(page, 'bilibili');
  const dialog = host.getByRole('dialog');
  const logo = host.locator('.fm-mark');
  const toggle = host.getByRole('switch', { name: '播放倍速' });
  await expect(host).toHaveAttribute('data-theme', 'light');
  await expect(dialog).toHaveCSS('font-family', /PingFang SC/);
  await expect(dialog).toHaveCSS('border-radius', '10px');
  await page.evaluate(() => {
    document.documentElement.style.cssText =
      '--brand_blue:#0099C8;--brand_pink:#F35D9F;--bg1:rgb(19, 20, 27);--text1:#e3eef7;';
  });
  await expect(host).toHaveAttribute('data-theme', 'dark');
  await expect(host).toHaveAttribute('data-native-palette', '');
  await expect(dialog).toHaveCSS('background-color', 'rgb(19, 20, 27)');
  await expect(dialog).toHaveCSS('color', 'rgb(227, 238, 247)');
  await expect(logo).toHaveCSS('background-color', 'rgb(243, 93, 159)');
  await expect(toggle).toHaveCSS('background-color', 'rgb(0, 153, 200)');
  await host.getByRole('button', { name: '外观与工具栏' }).click();
  await host.getByRole('button', { name: '浅色', exact: true }).click();
  await expect(host).not.toHaveAttribute('data-native-palette', '');
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await host.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.locator('[data-frametica-tools]')).toHaveAttribute('data-theme', 'dark');
});

test('YouTube follows site tokens and never pairs dark text with a stale dark surface', async ({ page }) => {
  const host = await open(page, 'youtube');
  await page.evaluate(() => {
    document.documentElement.style.cssText =
      '--yt-spec-base-background:#111821;--yt-spec-text-primary:#dcebf4;--yt-spec-10-percent-layer:#273145;';
  });
  const dialog = host.getByRole('dialog');
  await expect(host).toHaveAttribute('data-theme', 'dark');
  await expect(dialog).toHaveCSS('font-family', /Roboto/);
  await expect(dialog).toHaveCSS('background-color', 'rgb(17, 24, 33)');
  await expect(dialog).toHaveCSS('color', 'rgb(220, 235, 244)');
  await expect(host.locator('.fm-search').first()).toHaveCSS('border-top-left-radius', '999px');
  await expect(host.locator('.fm-mark')).toHaveCSS('background-color', 'rgb(255, 55, 93)');
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await expect(host).toHaveAttribute('data-theme', 'light');
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dialog).toHaveCSS('color', 'rgb(15, 15, 15)');
});

test('installed Bilibili page styling and UI appearance follow the same mode without repainting video', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const host = await open(page, 'bilibili', { enabled: { 'bilibili-theme': true } });
  const launcher = page.locator('[data-frametica-tools]');
  await expect(host).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(host).toHaveAttribute('data-theme', 'dark');
  await expect(host.getByRole('dialog')).toHaveCSS('background-color', 'rgb(22, 24, 29)');
  await expect(launcher).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(host).toHaveAttribute('data-theme', 'light');
  await expect(launcher).toHaveAttribute('data-theme', 'light');
});

test('custom white and black swatches remain legible in both modes', async ({ page }) => {
  const source = { id: 'personal', name: 'Local' };
  const plugin = {
    id: 'test',
    label: 'White',
    description: 'Test',
    author: 'Local',
    version: '1.0.0',
    sites: ['bilibili'],
    theme: { style: 'bilibili', accent: '#ffffff', darkAccent: '#000000' },
  };
  const host = await open(page, 'bilibili', {
    library: { installations: [{ origin: source, pkg: plugin }] },
    appearance: { skin: 'personal/test' },
  });
  for (const dark of [false, true]) {
    if (dark) await page.evaluate(() => document.documentElement.setAttribute('dark', ''));
    await expect(host).toHaveCSS('--fm-brand', dark ? '#000000' : '#ffffff');
    const contrast = await host.locator('.fm-result[aria-pressed="true"]').evaluate((button) => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const luminance = (color) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data]
          .slice(0, 3)
          .map((value) => value / 255)
          .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return r * 0.2126 + g * 0.7152 + b * 0.0722;
      };
      const { color, backgroundColor } = getComputedStyle(button);
      const a = luminance(color),
        b = luminance(backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
});
