import { expect, test as base } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const movie = fileURLToPath(new URL('./fixtures/test-video.webm', import.meta.url));
const origin = 'https://www.bilibili.com';
const url = origin + '/video/BV1fa411b7G3/?p=2&spm_id_from=first';
const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' };

const test = base.extend({
  checkRuntimeErrors: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && message.text().includes('[Frametica]')) errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

async function load(page, path = url) {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="zh-CN"><head><title>视频页</title></head><body><video id="preview" muted></video><div id="bilibili-player"><div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-wrap"><video preload="auto" src="/test-video.webm" muted></video></div><div class="bpx-player-control-bottom-left"></div><button class="bpx-player-ctrl-web">Web</button></div></div></body></html>',
      });
    if (new URL(request.url()).pathname === '/test-video.webm')
      return route.fulfill({ path: movie, contentType: 'video/webm' });
    if (request.url() === 'https://i0.hdslb.com/cover.jpg')
      return route.fulfill({
        contentType: 'image/svg+xml',
        headers: { 'access-control-allow-origin': '*' },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="#197eaf"/></svg>',
      });
    return route.abort();
  });
  await page.goto(path);
  await page.evaluate(() => {
    window.__INITIAL_STATE__ = {
      videoData: {
        aid: 32567,
        bvid: 'BV1fa411b7G3',
        cid: 101,
        title: '测试视频',
        pic: '//i0.hdslb.com/cover.jpg',
        owner: { name: 'Frametica' },
        pages: [
          { page: 1, cid: 101, part: '开始' },
          { page: 2, cid: 102, part: '进阶' },
        ],
      },
      epInfo: { id: 1337, aid: 456, cid: 789, cover: 'http://i0.hdslb.com/cover.jpg', long_title: '第一集' },
      mediaInfo: { title: '测试番剧' },
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copied = value;
        },
      },
    });
    const container = document.querySelector('.bpx-player-container');
    document.querySelector('.bpx-player-ctrl-web').onclick = () => {
      container.dataset.screen = container.dataset.screen === 'web' ? 'normal' : 'web';
    };
    if (location.hostname === 'live.bilibili.com') document.getElementById('bilibili-player').id = 'live-player';
  });
  await page.addScriptTag({ path: script });
}

const launcher = (page) => page.getByRole('button', { name: 'Frametica 工具', exact: true });
async function openTool(page, label) {
  await launcher(page).click();
  await page.getByRole('button', { name: label, exact: true }).click();
}

test('Bilibili attaches native controls to the active player and follows web fullscreen and navigation', async ({
  page,
}) => {
  await load(page);
  const bar = page.locator('.bpx-player-control-bottom-left [data-frametica-toolbar="native"]');
  const video = page.locator('#bilibili-player video');
  await expect(bar).toHaveCount(2);
  await bar.getByRole('button', { name: /Increase speed|提高倍速|加速/ }).click();
  await expect(video).toHaveJSProperty('playbackRate', 1.25);
  await expect(page.locator('#preview')).toHaveJSProperty('playbackRate', 1);
  await page.keyboard.press('Shift+ArrowDown');
  await expect(video).toHaveJSProperty('playbackRate', 1);
  await page.locator('#bilibili-player').evaluate((root) => {
    root.style.width = '640px';
  });
  await expect(page.locator('[data-frametica-slot="bilibili-speed"]')).toBeHidden();
  await bar.getByRole('button', { name: /Capture video frame|视频截图|截帧/ }).click();
  await expect(page.locator('[data-frametica-frame-gallery] img')).toBeVisible();
  await page.keyboard.press('w');
  await expect(page.locator('.bpx-player-container')).toHaveAttribute('data-screen', 'web');
  await expect(launcher(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(launcher(page)).toBeVisible();
  await page.evaluate(() => {
    const old = document.querySelector('.bpx-player-control-bottom-left');
    old.replaceWith(old.cloneNode(false));
    document.querySelector('.bpx-player-ctrl-web').remove();
  });
  await expect(bar).toHaveCount(2);
  await page.keyboard.press('w');
  await expect(page.locator('[data-frametica-web-fullscreen]')).toBeVisible();
  await page.evaluate(() => history.pushState({}, '', '/'));
  await expect(bar).toHaveCount(0);
  await expect(page.locator('[data-frametica-scroll-lock]')).toHaveCount(0);
  await expect(launcher(page)).toHaveCount(0);
});

test('Bilibili localizes cover actions and the frame gallery', async ({ page }) => {
  await load(page);
  await openTool(page, '查看封面');
  const cover = page.getByRole('dialog', { name: '视频封面' });
  await expect(cover.getByRole('img', { name: '视频封面' })).toBeVisible();
  await cover.getByRole('button', { name: '复制封面链接' }).click();
  await expect(cover.getByRole('status')).toHaveText('已复制封面链接。');
  expect(await page.evaluate(() => window.copied)).toBe('https://i0.hdslb.com/cover.jpg');
  await cover.getByRole('button', { name: '关闭视频封面' }).click();
  await page.getByRole('button', { name: '视频截图' }).click();
  const frames = page.getByRole('region', { name: '截图列表' });
  await expect(frames.getByRole('img', { name: /截图 / })).toBeVisible();
  await frames.getByRole('button', { name: '收起截图列表' }).click();
  await page.getByRole('button', { name: '展开截图列表' }).click();
  await frames.getByRole('button', { name: '清空截图' }).click();
  await expect(frames).toHaveCount(0);
});

test('Bilibili keeps the part in share links, uses its own PNG branding, and drops stale views on SPA transitions', async ({
  page,
}) => {
  await load(page);
  await openTool(page, '视频信息与链接');
  const details = page.getByRole('dialog', { name: '视频信息' });
  await expect(details.getByText('102', { exact: true })).toBeVisible();
  await details.getByRole('button', { name: '复制带时间戳的链接' }).click();
  expect(await page.evaluate(() => window.copied)).toBe(origin + '/video/BV1fa411b7G3/?p=2&t=0');
  await page.keyboard.press('Escape');
  await openTool(page, '生成分享卡片');
  const card = page.getByRole('dialog', { name: '视频分享卡片' });
  await expect(card.getByRole('img', { name: /测试视频 · 进阶/ })).toHaveJSProperty('naturalWidth', 1200);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    card.getByRole('button', { name: '下载 PNG' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('bilibili-BV1fa411b7G3-p2-share.png');
  const png = await readFile(await download.path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  await page.evaluate(() => history.pushState({}, '', '/bangumi/play/ep1337?spm_id_from=test'));
  await expect(card).toHaveCount(0);
  await openTool(page, '视频信息与链接');
  await expect(details.getByText('789', { exact: true })).toBeVisible();
  await expect(details.getByText('测试番剧 · 第一集')).toBeVisible();
  await details.getByRole('button', { name: '复制视频链接' }).click();
  expect(await page.evaluate(() => window.copied)).toBe(origin + '/bangumi/play/ep1337');
});

test('Bilibili requests the current subtitle track only on demand, searches cues and exports SRT', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => {
    if (request.url().includes('/x/player/')) requests.push(request.url());
  });
  await load(page);
  await page.route('https://api.bilibili.com/x/player/wbi/v2?**', (route) =>
    route.fulfill({
      headers: cors,
      json: {
        code: 0,
        data: {
          subtitle: {
            subtitles: [
              { lan: 'zh-CN', lan_doc: '中文', subtitle_url: '//aisubtitle.hdslb.com/zh.json' },
              { lan: 'en', lan_doc: 'English', subtitle_url: 'https://aisubtitle.hdslb.com/en.json' },
              { lan: 'test', lan_doc: 'Skip', subtitle_url: 'https://hdslb.com.example.org/file.json' },
            ],
          },
        },
      },
    }),
  );
  await page.route('https://aisubtitle.hdslb.com/**', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        body: route.request().url().endsWith('/en.json')
          ? [{ from: 0.234, to: 1.25, content: 'English subtitle' }]
          : [
              { from: 0.35, to: 0.5, content: '后一条' },
              { from: 0, to: 0.35, content: '第一条' },
              { from: -1, to: 0, content: '无效' },
            ],
      },
    }),
  );
  await expect(launcher(page)).toBeVisible();
  expect(requests).toEqual([]);
  await openTool(page, '查看字幕');
  const modal = page.getByRole('dialog', { name: '视频字幕' });
  await expect(modal.getByRole('listitem')).toHaveCount(2);
  expect(requests).toEqual(['https://api.bilibili.com/x/player/wbi/v2?aid=32567&cid=102']);
  await modal.getByRole('searchbox').fill('后一');
  await expect(modal.getByRole('listitem')).toHaveCount(1);
  // The local test movie has no seekable ranges. Record the requested time on its element.
  await page.locator('#bilibili-player video').evaluate((video) => {
    Object.defineProperty(video, 'currentTime', { value: 0, writable: true });
  });
  await modal.getByRole('button', { name: /后一条/ }).click();
  await expect
    .poll(() => page.locator('#bilibili-player video').evaluate((video) => video.currentTime))
    .toBeCloseTo(0.35);
  await modal.getByRole('combobox', { name: '字幕语言' }).click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.getByRole('option', { name: 'English' }).click();
  await expect(modal.getByText('English subtitle')).toBeVisible();
  await modal.getByRole('button', { name: '复制文本' }).click();
  expect(await page.evaluate(() => window.copied)).toBe('English subtitle');
  await modal.getByRole('combobox', { name: '字幕格式' }).click();
  await page.getByRole('option', { name: 'SRT' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    modal.getByRole('button', { name: '下载字幕' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('captions-BV1fa411b7G3-p2-en.srt');
  expect(await readFile(await download.path(), 'utf8')).toContain('00:00:00,234 --> 00:00:01,250\nEnglish subtitle');
  await page.evaluate(() => history.replaceState({}, '', '/video/BV1fa411b7G3/'));
  await expect(modal).toHaveCount(0);
});

test('Bilibili falls back to native text tracks and disables frame reading on custom playback elements', async ({
  page,
}) => {
  await load(page);
  await page.evaluate(() => {
    const video = document.querySelector('#bilibili-player video');
    const track = video.addTextTrack('subtitles', 'English', 'en');
    track.mode = 'hidden';
    track.addCue(new VTTCue(0, 1, 'Browser subtitles'));
  });
  await openTool(page, '查看字幕');
  await expect(page.getByText('Browser subtitles', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const bwp = document.createElement('bwp-video');
    bwp.playbackRate = 1;
    bwp.currentTime = 0;
    document.querySelector('#bilibili-player video').replaceWith(bwp);
  });
  await expect(page.getByRole('dialog', { name: '视频字幕' })).toHaveCount(0);
  const bar = page.locator('[data-frametica-toolbar="native"]');
  await expect(bar.getByRole('button', { name: /Capture video frame|视频截图|截帧/ })).toBeDisabled();
  await bar.getByRole('button', { name: /Increase speed|提高倍速|加速/ }).click();
  await expect(page.locator('bwp-video')).toHaveJSProperty('playbackRate', 1.25);
});

test('Bilibili limits live room tools to the player and omits timestamp links', async ({ page }) => {
  await load(page, 'https://live.bilibili.com/1234?from=home');
  await openTool(page, '视频信息与链接');
  const details = page.getByRole('dialog', { name: '视频信息' });
  await expect(details.getByText('https://live.bilibili.com/1234', { exact: true })).toBeVisible();
  await expect(details.getByText('带时间戳的链接')).toHaveCount(0);
});

test('Bilibili extends a lazy speed menu and keeps custom rates across menu replacement', async ({ page }) => {
  await load(page);
  await page.locator('#bilibili-player').evaluate((root) => {
    const menu = document.createElement('ul');
    const display = document.createElement('span');
    display.className = 'bpx-player-ctrl-playbackrate-result';
    display.textContent = '倍速';
    menu.className = 'bpx-player-ctrl-playbackrate-menu';
    for (const value of ['2.0x', '1.0x', '0.5x']) {
      const item = document.createElement('li');
      item.textContent = value;
      menu.append(item);
    }
    root.append(display, menu);
  });
  const menu = page.locator('.bpx-player-ctrl-playbackrate-menu');
  await expect(menu.getByRole('button', { name: '切换到 2.5×' })).toBeVisible();
  await expect(menu.getByRole('button', { name: '切换到 2×' })).toHaveCount(0);
  await menu.getByRole('spinbutton', { name: '新倍速' }).fill('1.4');
  await menu.getByRole('button', { name: '添加倍速' }).click();
  const custom = menu.getByRole('button', { name: '切换到 1.4×' });
  await custom.click();
  await expect(page.locator('#bilibili-player video')).toHaveJSProperty('playbackRate', 1.4);
  await expect(custom).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.bpx-player-ctrl-playbackrate-result')).toHaveAttribute(
    'data-frametica-speed-display',
    '1.4x',
  );
  await menu.evaluate((old) => old.replaceWith(old.cloneNode(false)));
  await expect(custom).toHaveCount(1);
  await menu.getByRole('button', { name: '移除 1.4×' }).click();
  await expect(custom).toHaveCount(0);
});
