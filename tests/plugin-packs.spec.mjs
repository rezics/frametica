import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const movie = fileURLToPath(new URL('./fixtures/test-video.webm', import.meta.url));
const videoPage = 'https://www.bilibili.com/video/BV1fa411b7G3/';
const frame =
  '<div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-wrap"><video muted preload="metadata" src="/fixture.webm"></video></div><div class="bpx-player-control-bottom-left"></div></div>';

test('Bilibili packages coexist and only run on the domains they declare', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (event) => {
    if (event.text().includes('[Frametica]') && ['error', 'warning'].includes(event.type())) errors.push(event.text());
  });
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.url().endsWith('fixture.webm')) return route.fulfill({ path: movie, contentType: 'video/webm' });
    if (request.resourceType() !== 'document') return route.abort();
    const site = new URL(request.url()).hostname;
    const player =
      site === 'www.bilibili.com'
        ? '<div id="bilibili-player">' + frame + '</div>'
        : site === 'live.bilibili.com'
          ? '<div id="live-player">' + frame + '</div>'
          : '';
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="zh-CN"><body><main>' + player + '</main></body></html>',
    });
  });
  async function open(url, enabled = {}) {
    await page.goto(url);
    await page.evaluate((flags) => {
      window.__INITIAL_STATE__ = {
        videoData: { aid: 42, cid: 1001, bvid: 'BV1fa411b7G3', title: 'Example', pic: '//i0.hdslb.com/test.jpg' },
      };
      window.GM_getValue = () => ({ enabled: flags });
      window.GM_registerMenuCommand = (_name, open) => {
        window.openPlugins = open;
        return 1;
      };
    }, enabled);
    await page.addScriptTag({ path: script });
    await page.evaluate(() => window.openPlugins());
    const manager = page.getByRole('dialog', { name: 'Frametica 设置' });
    await expect(manager).toBeVisible();
    return manager;
  }
  const initial = await open(videoPage);
  const identifiers = async (modal) =>
    modal.locator('.fm-result').evaluateAll((rows) => rows.map((row) => row.dataset.plugin));
  const included = await identifiers(initial);
  await initial.getByRole('button', { name: '插件库', exact: true }).click();
  const extras = await identifiers(initial);
  expect(extras.filter((id) => id?.startsWith('bilibili-')).length).toBeGreaterThanOrEqual(42);
  expect(extras).toEqual(
    expect.arrayContaining([
      'frame-step',
      'speed-chooser',
      'ab-loop',
      'video-transform',
      'picture-in-picture',
      'sleep-timer',
      'theme.iris',
    ]),
  );
  const all = new Set([...included, ...extras]);
  expect(all.size).toBe(included.length + extras.length);
  const flags = Object.fromEntries(extras.map((id) => [id, true]));
  for (const [url, active, blocked] of [
    [videoPage, 'bilibili-player-keys', 'bilibili-live-clean'],
    ['https://live.bilibili.com/12345', 'bilibili-live-clean', 'bilibili-player-keys'],
    ['https://t.bilibili.com/', 'bilibili-feed-layout', 'bilibili-live-clean'],
    ['https://space.bilibili.com/42/dynamic', 'bilibili-post-images', 'bilibili-live-volume'],
  ]) {
    const manager = await open(url, flags);
    await expect(manager.locator('.fm-result')).toHaveCount(all.size);
    await expect(manager.locator('[data-state="failed"]')).toHaveCount(0);
    await expect(manager.locator('[data-plugin="' + active + '"] .fm-status')).toHaveAttribute('data-state', 'active');
    await expect(manager.locator('[data-plugin="' + blocked + '"] .fm-status')).toHaveAttribute(
      'data-state',
      'blocked',
    );
    await manager.getByRole('button', { name: '关于', exact: true }).click();
    await expect(manager.getByText('未发现插件错误。')).toBeVisible();
  }
  expect(errors).toEqual([]);
});
