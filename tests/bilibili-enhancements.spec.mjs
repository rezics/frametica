import { expect, test as base } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const videoUrl = 'https://www.bilibili.com/video/BV1ABC/?p=1';
const player = `<div id="bilibili-player"><div class="bpx-player-container">
  <div class="bpx-player-video-wrap"><video></video></div>
  <div class="bpx-player-dm-switch"><input type="checkbox" checked></div>
  <div class="bpx-player-ctrl-quality">
    <button data-value="120" disabled>4K</button>
    <button data-value="116">1080P 60 帧 <span>大会员</span></button>
    <button data-value="80">1080P</button><button data-value="64">720P</button>
  </div>
  <button class="bpx-player-ctrl-wide">宽屏</button>
  <div class="bpx-player-row-dm-wrap">弹幕</div>
  <div class="bpx-player-popup-follow">关注</div>
  <div class="bpx-player-control-bottom-left"></div>
</div></div>`;

const test = base.extend({
  checkErrors: [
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

async function setup(page, features, html = player, url = videoUrl) {
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body>' + html + '</body></html>',
        })
      : route.abort(),
  );
  await page.goto(url);
  await page.evaluate((options) => {
    window.settings = { options, enabled: Object.fromEntries(Object.keys(options).map((id) => [id, true])) };
    window.GM_getValue = () => window.settings;
    window.GM_setValue = (_key, settings) => {
      window.settings = settings;
    };
    window.GM_registerMenuCommand = (_name, handler) => {
      window.openManager = handler;
      return 1;
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copied = value;
        },
      },
    });
    window.__INITIAL_STATE__ = {
      videoData: {
        bvid: 'BV1ABC',
        cid: 77,
        pages: [
          { page: 1, cid: 77 },
          { page: 2, cid: 78 },
        ],
        title: 'Test',
        pic: '//i0.hdslb.com/cover.png',
      },
    };
    const video = document.querySelector('video');
    if (video) {
      Object.defineProperties(video, {
        readyState: { value: 4 },
        duration: { value: 240 },
        currentTime: { value: 30, writable: true },
      });
      video.volume = 0.5;
    }
    window.clicked = [];
    document.addEventListener('click', (event) => {
      const node = event.target;
      if (node.dataset?.value) window.clicked.push(node.dataset.value);
    });
  }, features);
}

async function run(page) {
  await page.addScriptTag({ path: script });
  await page.waitForFunction(() => window.openManager !== undefined);
}

const button = (where, name) => where.getByRole('button', { name, exact: true });

async function openTool(page, name) {
  await button(page, 'Frametica 工具').click();
  await button(page, name).click();
}

test('Bilibili optional styles install, update, disable and uninstall from the manager without reloading', async ({
  page,
}) => {
  await setup(
    page,
    {},
    '<header class="bili-header"><div class="bili-header__banner">Banner</div><div class="bili-header__channel">Channels</div></header>',
    'https://www.bilibili.com/',
  );
  await run(page);
  const banner = page.getByText('Banner', { exact: true });
  const channels = page.getByText('Channels', { exact: true });
  const name = '精简顶栏';
  await expect(banner).toBeVisible();
  await page.evaluate(() => window.openManager());
  await button(page, '插件库').click();
  await page.getByRole('searchbox').fill(name);
  await button(page, name).click();
  await button(page, '安装').click();
  await button(page.getByRole('dialog', { name: '安装 · ' + name }), '安装').click();
  await expect(banner).toBeHidden();
  await expect(channels).toBeVisible();
  await page.getByRole('switch', { name: '隐藏顶部横幅' }).click();
  await page.getByRole('switch', { name: '隐藏频道导航' }).click();
  await button(page, '保存').click();
  await expect(banner).toBeVisible();
  await expect(channels).toBeHidden();
  await page.evaluate(() => window.openManager());
  await button(page, name).click();
  await page.getByRole('switch', { name }).click();
  await button(page, '保存').click();
  await expect(channels).toBeVisible();
  await page.evaluate(() => window.openManager());
  await button(page, name).click();
  await button(page, '卸载').click();
  await button(page.getByRole('dialog', { name, exact: true }), '卸载').click();
  await expect(button(page, name)).toHaveCount(0);
  expect(await page.evaluate(() => window.settings.enabled['bilibili-header'])).toBeUndefined();
});

test('Bilibili playback defaults honor quality restrictions and restore speed when the same player changes parts', async ({
  page,
}) => {
  await setup(
    page,
    {
      'bilibili-speed-memory': { rate: 1.5 },
      'bilibili-quality': { limit: '2160' },
      'bilibili-danmaku': { opacity: 50 },
      'bilibili-auto-next': { mode: 'parts' },
      'bilibili-playback-defaults': { action: 'site', restart: true, volume: 30 },
      'bilibili-player-popups': {},
      'bilibili-episode-keys': {},
    },
    player +
      `<div class="video-pod"><span class="amt">1/2</span><div class="auto-play"><button class="switch-btn" data-value="auto">Auto</button></div>
  <button class="video-pod__item active">P1</button><button class="video-pod__item" data-value="next">P2</button></div>`,
  );
  await run(page);
  const video = page.locator('video');
  await expect(video).toHaveJSProperty('playbackRate', 1.5);
  await expect(video).toHaveJSProperty('volume', 0.3);
  await expect(video).toHaveJSProperty('currentTime', 0);
  await expect(page.locator('.bpx-player-popup-follow')).toBeHidden();
  await expect(page.locator('.bpx-player-dm-switch input')).not.toBeChecked();
  await expect(page.locator('.bpx-player-row-dm-wrap')).toHaveCSS('opacity', '0.5');
  await page.keyboard.press('Alt+ArrowDown');
  expect(await page.evaluate(() => window.clicked)).toEqual(['80', 'auto', 'next']);
  await video.evaluate((el) => {
    el.playbackRate = 1.75;
  });
  await expect.poll(() => page.evaluate(() => window.settings.options['bilibili-speed-memory'].rate)).toBe(1.75);
  await page.evaluate(() => {
    document.querySelector('.amt').textContent = '2/2';
    history.pushState({}, '', '?p=2&t=7');
    document.querySelector('video').playbackRate = 1;
    document.querySelector('video').currentTime = 7;
  });
  await expect(video).toHaveJSProperty('playbackRate', 1.75);
  await expect(video).toHaveJSProperty('currentTime', 7);
  expect(await page.evaluate(() => window.clicked)).toEqual(['80', 'auto', 'next', '80']);
});

test('Auto-pause follows the video in mini mode and resumes only after it becomes visible', async ({ page }) => {
  await setup(page, { 'bilibili-auto-pause': { offscreen: true } }, player + '<div style="height:2000px"></div>');
  const video = page.locator('video');
  await video.evaluate((el) => {
    Object.defineProperty(el, 'paused', { writable: true, value: false });
    el.pause = () => {
      el.paused = true;
    };
    el.play = async () => {
      el.paused = false;
    };
    el.style.cssText = 'position:fixed;top:50px;left:50px;width:300px;height:160px';
    document.getElementById('bilibili-player').style.height = '300px';
  });
  await run(page);
  await page.evaluate(() => window.scrollTo(0, 1000));
  await expect(page.locator('#bilibili-player')).not.toBeInViewport();
  await expect(video).toBeInViewport();
  await video.evaluate((el) => {
    el.style.position = 'static';
  });
  await expect(video).toHaveJSProperty('paused', true);
  await video.evaluate((el) => {
    el.style.position = 'fixed';
  });
  await expect(video).toHaveJSProperty('paused', false);
});

test('Bilibili pointer controls attach once per player and URL cleanup retains functional parameters', async ({
  page,
}) => {
  await setup(
    page,
    {
      'bilibili-clean-links': {},
      'bilibili-player-clock': {},
      'bilibili-pointer': { step: 10, doubleClick: 'web' },
    },
    player,
    videoUrl + '&vd_source=tracking&spm_id_from=x&t=6#reply7',
  );
  await run(page);
  await expect(page).toHaveURL(videoUrl + '&t=6#reply7');
  await expect(page.locator('[data-frametica-clock]')).toContainText('剩余 4 分钟');
  const video = page.locator('video');
  await video.dispatchEvent('wheel', { deltaY: -1 });
  await expect(video).toHaveJSProperty('volume', 0.6);
  await video.dispatchEvent('wheel', { deltaY: -1, ctrlKey: true });
  await expect(video).toHaveJSProperty('volume', 0.6);
  await video.dispatchEvent('dblclick');
  await expect(page.locator('[data-frametica-web-fullscreen]')).toHaveCount(1);
  await page.evaluate(() => history.pushState({}, '', '?p=2&vd_source=tracked'));
  await expect(page).toHaveURL('https://www.bilibili.com/video/BV1ABC/?p=2');
  await expect(page.locator('[data-frametica-clock]')).toHaveCount(1);
});

test('Bilibili filters inserted and recycled posts and copies canonical links without activating unrelated features', async ({
  page,
}) => {
  await setup(
    page,
    {
      'bilibili-feed-filter': { words: '广告，demo', authors: 'Bob' },
      'bilibili-feed-actions': {},
      'bilibili-player-clock': {},
      'bilibili-home': {},
    },
    `<div class="bili-dyn-list__item" data-did="654"><div class="bili-dyn-item">
    <div class="bili-dyn-title__text">Anna</div><div class="bili-dyn-content">DEMO</div>
    <div class="bili-dyn-item__footer"></div>
  </div></div><div class="bili-feed4"><div class="recommended-swipe">Carousel</div></div>`,
    'https://t.bilibili.com/',
  );
  await run(page);
  const post = page.locator('[data-did="654"]');
  await expect(post).toBeHidden();
  await expect(page.getByText('Carousel')).toBeVisible();
  await post.locator('.bili-dyn-content').evaluate((node) => {
    node.textContent = 'Normal post';
  });
  await expect(post).toBeVisible();
  await button(post, '复制链接').click();
  expect(await page.evaluate(() => window.copied)).toBe('https://t.bilibili.com/654');
  await page.evaluate(() =>
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="bili-dyn-item" data-did="123"><div class="bili-dyn-title__text">Bob</div><div>Popular</div></div>',
    ),
  );
  await expect(page.locator('[data-did="123"]')).toBeHidden();
});

test('Bilibili comment helpers support lazy shadow trees, reply URLs and keyword blocking', async ({ page }) => {
  await setup(page, { 'bilibili-comments': { words: 'spoiler' } }, '<bili-comments></bili-comments>');
  await run(page);
  await page.evaluate(() => {
    const comments = document.querySelector('bili-comments').attachShadow({ mode: 'open' });
    for (const [id, message] of [
      ['1099', 'regular'],
      ['1133', 'spoiler'],
    ]) {
      const thread = document.createElement('bili-comment-thread-renderer');
      thread.__data = { rpid_str: id, content: { message } };
      const content = thread.attachShadow({ mode: 'open' });
      content.innerHTML =
        '<span>' +
        message +
        '</span><bili-comment-user-medal>medal</bili-comment-user-medal><bili-comment-action-buttons-renderer></bili-comment-action-buttons-renderer>';
      content.querySelector('bili-comment-action-buttons-renderer').attachShadow({ mode: 'open' });
      comments.append(thread);
    }
  });
  await expect(page.getByText('spoiler', { exact: true })).toBeHidden();
  await expect(page.getByText('regular', { exact: true })).toBeVisible();
  await expect(page.locator('bili-comment-user-medal').first()).toBeHidden();
  await button(page, '复制链接').click();
  expect(await page.evaluate(() => window.copied)).toBe('https://www.bilibili.com/video/BV1ABC/#reply1099');
});

test('Bilibili live defaults use offered quality and hide gift noise while leaving regular chat accessible', async ({
  page,
}) => {
  await setup(
    page,
    { 'bilibili-live-clean': {}, 'bilibili-live-defaults': {}, 'bilibili-live-volume': {} },
    '<div id="live-player"><video></video></div><div class="chat-item gift-item">gift</div><div class="chat-item">message</div>',
    'https://live.bilibili.com/123',
  );
  await page.evaluate(() => {
    window.livePlayer = {
      getPlayerInfo: () => ({ quality: 80, qualityCandidates: [{ qn: -1 }, { qn: 4000 }, { qn: 80 }] }),
      switchQuality: (quality) => (window.changed = quality),
    };
  });
  await run(page);
  expect(await page.evaluate(() => window.changed)).toBe(4000);
  await expect(page.getByText('gift', { exact: true })).toBeHidden();
  await expect(page.getByText('message', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('video')).toHaveJSProperty('volume', 0.1);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('video')).toHaveJSProperty('volume', 0.5);
});

test('Bilibili danmaku archive uses current CID, searches locally, saves ASS and seeks by timestamp', async ({
  page,
}) => {
  await setup(page, { 'bilibili-danmaku-export': {} });
  await page.route('https://api.bilibili.com/x/v1/dm/list.so?oid=77', (route) =>
    route.fulfill({
      contentType: 'application/xml',
      headers: { 'access-control-allow-origin': '*' },
      body: '<i><d p="22,1,25,16711680">Comment &amp; {test}</d><d p="1.25,4,25,16777215">Hello</d></i>',
    }),
  );
  await run(page);
  await openTool(page, '搜索与下载弹幕');
  const dialog = page.getByRole('dialog', { name: '弹幕列表' });
  await expect(dialog.getByRole('status')).toHaveText('2 / 2');
  await dialog.getByRole('searchbox').fill('hello');
  await expect(dialog.getByRole('status')).toHaveText('1 / 2');
  const [download] = await Promise.all([page.waitForEvent('download'), button(dialog, 'ASS').click()]);
  expect(download.suggestedFilename()).toBe('BV1ABC-p1-danmaku.ass');
  const ass = await readFile(await download.path(), 'utf8');
  expect(ass).toContain('00:00:01.25');
  expect(ass).toContain('Comment & ｛test｝');
  await dialog.getByRole('button', { name: /Hello/ }).click();
  await expect(page.locator('video')).toHaveJSProperty('currentTime', 1.25);
  await expect(dialog).toHaveCount(0);
});

test('Bilibili downloads only list current direct CDN files and close when changing videos', async ({ page }) => {
  await setup(page, { 'bilibili-media-download': {} });
  await page.evaluate(() => {
    window.__playinfo__ = {
      data: {
        quality: 80,
        dash: {
          video: [
            { id: 80, baseUrl: 'https://sample.bilivideo.com/77/77-1-1080.m4s', height: 1080, codecs: 'avc1.4d' },
            { id: 80, baseUrl: 'https://sample.bilivideo.com/78/78-1-1080.m4s' },
            { id: 120, baseUrl: 'https://sample.bilivideo.com/77/77-1-2160.m4s' },
            { id: 80, baseUrl: 'https://example.org/77/77-1-1080.m4s' },
          ],
          audio: [{ id: 1, baseUrl: 'https://sample.bilivideo.com/77/77-1-30280.m4s', bandwidth: 192000 }],
        },
      },
    };
    window.GM_download = ({ url, name, onload }) => {
      window.saved = { url, name };
      onload();
    };
  });
  await run(page);
  await openTool(page, '音视频下载');
  const dialog = page.getByRole('dialog', { name: '音视频下载' });
  await expect(dialog.getByRole('link')).toHaveCount(2);
  await button(dialog, '下载').first().click();
  expect(await page.evaluate(() => window.saved)).toEqual({
    url: 'https://sample.bilivideo.com/77/77-1-1080.m4s',
    name: 'BV1ABC-p1-video-1.mp4',
  });
  await page.evaluate(() => history.pushState({}, '', '?p=2'));
  await expect(dialog).toHaveCount(0);
  await openTool(page, '音视频下载');
  await expect(dialog.getByRole('link')).toHaveCount(1);
  await page.evaluate(() => {
    window.__playinfo__.data.is_drm = true;
  });
  await button(dialog, '刷新列表').click();
  await expect(dialog.getByRole('link')).toHaveCount(0);
});

test('Bilibili DOM danmaku filters duplicates and keywords, and seeks from valid timestamps only', async ({ page }) => {
  await setup(page, { 'bilibili-danmaku-filter': { words: 'Ad,剧透' } });
  await run(page);
  await page.evaluate(() => {
    document.querySelector('.bpx-player-row-dm-wrap').innerHTML = ['去 1：05', '去 1：05', '剧透', '超出 12:31']
      .map((text) => '<span class="bili-danmaku-x-dm">' + text + '</span>')
      .join('');
  });
  const rows = page.locator('.bili-danmaku-x-dm');
  await expect(rows.nth(1)).toBeHidden();
  await expect(rows.nth(2)).toBeHidden();
  await expect(rows.nth(3)).not.toHaveAttribute('data-frametica-dm-time');
  await rows.first().click();
  await expect(page.locator('video')).toHaveJSProperty('currentTime', 65);
  await rows.nth(2).evaluate((el) => {
    el.textContent = '普通弹幕';
  });
  await expect(rows.nth(2)).toBeVisible();
});

test('Bilibili original image downloads require a user gesture and a supported image host', async ({ page }) => {
  await setup(
    page,
    { 'bilibili-original-images': {} },
    '<div class="bili-dyn-item"><img width="128" height="100" src="https://i1.hdslb.com/bfs/new_dyn/test.jpg@100w_100h.webp" alt="poster"><img width="128" height="100" src="https://example.org/bfs/new_dyn/test.jpg" alt="other"></div>',
    'https://t.bilibili.com/',
  );
  await page.evaluate(() => {
    window.saved = [];
    window.GM_download = ({ url, name, onload }) => {
      window.saved.push({ url, name });
      onload();
    };
  });
  await run(page);
  await page.getByAltText('poster').dispatchEvent('click', { altKey: true });
  await page.getByAltText('other').click({ modifiers: ['Alt'] });
  expect(await page.evaluate(() => window.saved)).toEqual([]);
  await page.getByAltText('poster').click({ modifiers: ['Alt'] });
  expect(await page.evaluate(() => window.saved)).toEqual([
    { url: 'https://i1.hdslb.com/bfs/new_dyn/test.jpg', name: 'test.jpg' },
  ]);
});

test('Bilibili reading aids track playback, video filtering and dynamic DOM updates', async ({ page }) => {
  await setup(
    page,
    { 'bilibili-dim-page': {}, 'bilibili-video-filter': { titles: 'sponsor' }, 'bilibili-theme': { mode: 'always' } },
    player +
      '<div class="feed-card"><article class="bili-video-card"><span class="title">Sponsored title</span></article></div>',
  );
  await run(page);
  await expect(page.locator('.feed-card')).toBeHidden();
  await page.locator('.title').evaluate((el) => {
    el.textContent = 'Informative';
  });
  await expect(page.locator('.feed-card')).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('color-scheme', 'dark');
  const shade = page.locator('[data-frametica-dimmer]');
  await expect(shade).toBeHidden();
  await page.locator('video').evaluate((video) => {
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    video.dispatchEvent(new Event('play'));
  });
  await expect(shade).toBeVisible();
  await page.locator('video').evaluate((video) => {
    delete video.paused;
    video.dispatchEvent(new Event('pause'));
  });
  await expect(shade).toBeHidden();
});

test('Bilibili per-video speed can reset to its original value and survive a part switch', async ({ page }) => {
  await setup(page, { 'bilibili-speed-memory': { mode: 'video' } });
  await run(page);
  const speed = () => page.evaluate(() => JSON.parse(localStorage.getItem('frametica:bilibili:speeds') ?? '[]'));
  const video = page.locator('video');
  await video.evaluate((el) => {
    el.playbackRate = 1.75;
  });
  await expect.poll(speed).toEqual([['BV1ABC', 1.75]]);
  await video.evaluate((el) => {
    el.playbackRate = 1;
  });
  await expect.poll(speed).toEqual([['BV1ABC', 1]]);
  await video.evaluate((el) => {
    history.pushState({}, '', '?p=2');
    el.playbackRate = 1.5;
  });
  await expect(video).toHaveJSProperty('playbackRate', 1);
});
