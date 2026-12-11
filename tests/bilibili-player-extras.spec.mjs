import { expect, test as base } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const movie = fileURLToPath(new URL('./fixtures/test-video.webm', import.meta.url));
const content = `
<!doctype html><html lang="zh"><meta charset="utf-8"><title>沿着海岸线骑行_哔哩哔哩</title>
<style>
  body{margin:0;height:2400px;overflow-anchor:none;background:#f4f6fa}
  h1{margin:0;height:90px}
  #bilibili-player{height:360px;width:640px}
  .bpx-player-container{height:360px;width:640px;position:relative}
  .bpx-player-container[data-screen=mini]{position:fixed;bottom:21px;right:31px;width:270px;height:152px}
  .bpx-player-video-wrap,video{width:100%;height:100%;display:block}
  .bpx-player-ctrl-subtitle-box,.bpx-player-container[data-screen=mini] .bpx-player-control{display:none}
  .bpx-player-control{position:absolute;bottom:0;display:flex;background:white}
  .bpx-player-mini-close{position:absolute;top:0;right:0}
</style>
<h1 class="video-title">沿着海岸线骑行</h1>
<div id="bilibili-player">
  <div class="bpx-docker bpx-docker-major">
    <div class="bpx-player-container" data-screen="normal">
      <div class="bpx-player-video-wrap"><video src="/test-video.webm" preload="auto" muted></video></div>
      <div class="bpx-player-control">
        <button class="bpx-player-ctrl-play">播放</button>
        <div class="bpx-player-dm-switch"><div class="bui-area"><input type="checkbox" checked></div></div>
        <div class="bpx-player-ctrl-subtitle">
          <div class="bpx-player-ctrl-subtitle-result-wrap"><span class="bpx-player-ctrl-subtitle-result">字幕</span></div>
          <div class="bpx-player-ctrl-subtitle-box">
            <button class="bpx-player-ctrl-subtitle-close-switch bpx-state-active">关闭</button>
            <div class="bpx-player-ctrl-subtitle-major">
              <button class="bpx-player-ctrl-subtitle-language-item bpx-state-disabled">不可用</button>
              <button class="bpx-player-ctrl-subtitle-language-item">中文</button>
              <button class="bpx-player-ctrl-subtitle-language-item">English</button>
            </div>
          </div>
        </div>
        <div class="bpx-player-ctrl-wide" role="button" aria-label="宽屏">宽屏</div>
        <button class="bpx-player-ctrl-web">网页全屏</button>
      </div>
      <div class="bpx-player-mini-warp"><button class="bpx-player-mini-close">×</button></div>
    </div>
  </div>
</div>
<input type="text"><input type="range"><div contenteditable="true">评论</div>
</html>
`;

const test = base.extend({
  runtime: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()) && message.text().includes('[Frametica]'))
          errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const bar = (page) => page.locator('[data-frametica-mini-bar]');
const scroll = (page, y) => page.evaluate((top) => window.scrollTo(0, top), y);

async function load(page, { native = true, mini = {}, keys = true, shortcuts = {}, picture = false } = {}) {
  await page.route('**/*', (route) => {
    if (route.request().resourceType() === 'document')
      return route.fulfill({ contentType: 'text/html', body: content });
    if (route.request().url().endsWith('test-video.webm'))
      return route.fulfill({ path: movie, contentType: 'video/webm' });
    return route.abort();
  });
  await page.goto('https://www.bilibili.com/video/BV1TEST/');
  await page.evaluate(
    ({ native, mini, keys, shortcuts, picture }) => {
      const enabled = {
        'bilibili-mini-player': mini !== false,
        'bilibili-player-keys': keys,
        'video-transform': picture,
      };
      window.prefs = { enabled, shortcuts, options: { 'bilibili-mini-player': mini || {} } };
      window.GM_getValue = () => window.prefs;
      window.GM_setValue = (_key, prefs) => {
        window.prefs = prefs;
      };
      window.GM_registerMenuCommand = (name, open) => {
        if (name === 'Frametica 设置') window.openManager = open;
        return name;
      };
      const container = document.querySelector('.bpx-player-container');
      window.__INITIAL_STATE__ = {
        videoData: { bvid: 'BV1TEST', aid: 123, cid: 456, title: '沿着海岸线骑行', pic: '//i0.hdslb.com/cover.jpg' },
      };
      window.video = document.querySelector('video');
      if (native)
        window.addEventListener('scroll', () => {
          if (['normal', 'mini'].includes(container.dataset.screen)) {
            container.dataset.screen = scrollY > 450 ? 'mini' : 'normal';
          }
        });
      else document.getElementById('bilibili-player').style.height = 'auto';
      document.querySelector('.bpx-player-ctrl-wide').onclick = () => {
        container.dataset.screen = container.dataset.screen === 'wide' ? 'normal' : 'wide';
      };
      document.querySelector('.bpx-player-ctrl-web').onclick = () => {
        container.dataset.screen = container.dataset.screen === 'web' ? 'normal' : 'web';
      };
      const menu = document.querySelector('.bpx-player-ctrl-subtitle-box');
      menu.onclick = (event) => {
        menu.querySelector('.bpx-state-active').classList.remove('bpx-state-active');
        event.target.classList.add('bpx-state-active');
      };
      window.passed = [];
      document.addEventListener('keydown', (event) => {
        if (event.altKey) window.passed.push(event.key);
      });
    },
    { native, mini, keys, shortcuts, picture },
  );
  await page.addScriptTag({ path: script });
  await expect(button(page, 'Frametica 工具')).toBeVisible();
  return page.locator('.bpx-player-container');
}

test('native mini mode reuses the site video, drags with pointer and keyboard, clamps and returns to its place', async ({
  page,
}) => {
  const player = await load(page, { mini: { width: 360 } });
  await expect(bar(page)).toHaveCount(0);
  await scroll(page, 700);
  await expect(player).toHaveAttribute('data-screen', 'mini');
  const move = page.getByRole('group', { name: /拖动或使用方向键/ });
  await expect(move).toBeVisible();
  await expect(player).toHaveCSS('width', '360px');
  await expect(page.locator('[data-frametica-toolbar="floating"]')).toBeHidden();
  await expect(page.locator('.bpx-player-mini-close')).toBeHidden();
  const initial = await player.boundingBox();
  const grip = await move.boundingBox();
  await page.mouse.move(grip.x + 15, grip.y + 15);
  await page.mouse.down();
  await page.mouse.move(grip.x - 85, grip.y - 45, { steps: 5 });
  await page.mouse.up();
  expect((await player.boundingBox()).x).toBeCloseTo(initial.x - 100, 0);
  await move.press('ArrowUp');
  expect((await player.boundingBox()).y).toBeCloseTo(initial.y - 72, 0);
  await move.press('Home');
  expect((await player.boundingBox()).x).toBe(initial.x);
  await page.setViewportSize({ width: 330, height: 390 });
  await expect(player).toBeInViewport({ ratio: 1 });
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await button(page, '返回播放器').click();
  await expect(bar(page)).toHaveCount(0);
  await expect(player).toHaveAttribute('data-screen', 'normal');
  await expect(player).toHaveCSS('width', '640px');
  expect(await page.evaluate(() => window.video === document.querySelector('video'))).toBe(true);
});

test('fallback mini player keeps the layout, can be dismissed, and yields to web and native fullscreen', async ({
  page,
}) => {
  const player = await load(page, { native: false });
  const root = page.locator('#bilibili-player');
  await scroll(page, 710);
  await expect(bar(page)).toBeVisible();
  await expect(root).toHaveCSS('height', '360px');
  await button(page, '关闭迷你播放器').click();
  await expect(bar(page)).toHaveCount(0);
  await scroll(page, 900);
  await expect(player).toHaveCSS('position', 'relative');
  await scroll(page, 0);
  await expect(player).toBeInViewport();
  await scroll(page, 720);
  await expect(bar(page)).toBeVisible();
  await page.keyboard.press('Alt+w');
  await expect(player).toHaveAttribute('data-screen', 'normal');
  await player.evaluate((element) => {
    element.dataset.screen = 'web';
  });
  await expect(bar(page)).toHaveCount(0);
  await expect(page.locator('[data-frametica-mini-space]')).toHaveCount(0);
  await page.keyboard.press('Alt+m');
  await expect(bar(page)).toHaveCount(0);
  await player.evaluate((element) => {
    element.dataset.screen = 'normal';
  });
  await expect(bar(page)).toBeVisible();
  await player.evaluate((element) => {
    element.dataset.screen = 'full';
  });
  await expect(bar(page)).toHaveCount(0);
  await expect(player).toHaveCSS('position', 'relative');
});

test('an inline return action restores a manually floated video and its toolbar', async ({ page }) => {
  const player = await load(page);
  await page.keyboard.press('Alt+m');
  await expect(bar(page)).toBeVisible();
  await expect(page.getByRole('group', { name: /拖动或使用方向键/ })).toBeFocused();
  await button(page, '在此还原').click();
  await expect(bar(page)).toHaveCount(0);
  await expect(player).toHaveCSS('position', 'relative');
  await expect(page.locator('[data-frametica-toolbar="floating"]')).toBeVisible();
});

test('manual mode suppresses auto float until explicitly toggled and releases native styles on disable', async ({
  page,
}) => {
  const player = await load(page, { mini: { automatic: false, corner: 'left' } });
  await scroll(page, 800);
  await expect(player).toHaveCSS('visibility', 'hidden');
  await page.keyboard.press('Alt+m');
  await expect(bar(page)).toBeVisible();
  expect((await player.boundingBox()).x).toBeLessThan(24);
  await page.getByRole('group', { name: /拖动或使用方向键/ }).press('Escape');
  await expect(bar(page)).toHaveCount(0);
  await button(page, 'Frametica 工具').click();
  await button(page, '迷你播放器').click();
  await expect(bar(page)).toBeVisible();
  await page.evaluate(() => window.openManager());
  const settings = page.getByRole('dialog', { name: 'Frametica 设置' });
  await settings.getByRole('searchbox').fill('迷你播放器');
  await button(settings, '迷你播放器').click();
  await settings.getByRole('switch', { name: '迷你播放器' }).click();
  await button(settings, '保存').click();
  await expect(bar(page)).toHaveCount(0);
  await expect(player).toHaveCSS('width', '270px');
  await expect(player).toHaveCSS('visibility', 'visible');
  await expect(page.locator('.bpx-player-mini-close')).toBeVisible();
  expect(await player.evaluate((element) => element.style.getPropertyValue('--fm-mini-left'))).toBe('');
});

test('shortcuts invoke available native menu actions and leave inputs, missing controls and fullscreen alone', async ({
  page,
}) => {
  const player = await load(page);
  await page.evaluate(() => Object.defineProperty(window.video, 'currentTime', { value: 47, writable: true }));
  const dm = page.locator('.bpx-player-dm-switch input');
  await page.keyboard.press('Alt+0');
  await expect(page.locator('video')).toHaveJSProperty('currentTime', 0);
  await page.keyboard.press('Alt+b');
  await expect(dm).not.toBeChecked();
  await page.keyboard.press('Alt+c');
  const active = page.locator('.bpx-player-ctrl-subtitle-box .bpx-state-active');
  await expect(active).toHaveText('中文');
  await page
    .locator('.bpx-player-ctrl-subtitle-language-item')
    .last()
    .evaluate((element) => element.click());
  await page.keyboard.press('Alt+c');
  await expect(active).toHaveText('关闭');
  await page.keyboard.press('Alt+c');
  await expect(active).toHaveText('English');
  await page.keyboard.press('Alt+w');
  await expect(player).toHaveAttribute('data-screen', 'wide');
  await page.keyboard.press('Alt+w');
  await expect(player).toHaveAttribute('data-screen', 'normal');
  await player.evaluate((element) => {
    element.dataset.screen = 'full';
  });
  await page.keyboard.press('Alt+w');
  await expect(player).toHaveAttribute('data-screen', 'full');
  await page.locator('.bpx-player-ctrl-subtitle-major').evaluate((element) => element.remove());
  await page.keyboard.press('Alt+c');
  expect(await page.evaluate(() => window.passed)).toEqual(expect.arrayContaining(['w', 'c']));
  for (const selector of ['input[type=text]', 'input[type=range]', '[contenteditable]']) {
    await page.locator(selector).focus();
    await page.keyboard.press('Alt+b');
    await expect(dm).not.toBeChecked();
  }
});

test('remapping uses the shared registry and picture filters stay confined to the Bilibili video', async ({ page }) => {
  const player = await load(page, {
    picture: true,
    shortcuts: { 'bilibili.toggle-danmaku': { enabled: true, bindings: [{ key: 'Alt+j' }] } },
  });
  const dm = page.locator('.bpx-player-dm-switch input');
  await page.keyboard.press('Alt+b');
  await expect(dm).toBeChecked();
  await page.keyboard.press('Alt+j');
  await expect(dm).not.toBeChecked();
  await button(page, 'Frametica 工具').click();
  await button(page, '画面调整').click();
  const panel = page.getByRole('dialog', { name: '画面调整' });
  for (const label of ['亮度', '对比度', '饱和度'])
    await panel.getByRole('slider', { name: label }).press('ArrowRight');
  await expect(page.locator('video')).toHaveCSS('filter', /brightness\(1.01\).*contrast\(1.01\).*saturate\(1.01\)/);
  await expect(player).toHaveCSS('filter', 'none');
  await expect(page.locator('.bpx-player-control')).toHaveCSS('filter', 'none');
  await button(panel, '还原画面').click();
  await expect(page.locator('video')).toHaveCSS('filter', 'none');
});
