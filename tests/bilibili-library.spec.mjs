import { expect, test as base } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const site = 'https://www.bilibili.com';
const videoUrl = site + '/video/BV1xx411c7mD/';
const player =
  '<div id="bilibili-player"><div class="bpx-player-container"><div class="bpx-player-video-wrap"><video></video></div></div></div>';
const first = 'https://i0.hdslb.com/bfs/new_dyn/abc.png';
const second = 'https://i1.hdslb.com/bfs/album/xyz.gif';
const third = 'https://i2.hdslb.com/bfs/article/2026/photo.jpg';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Vj20AAAAASUVORK5CYII=',
  'base64',
);
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
const test = base.extend({
  checkErrors: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (['warning', 'error'].includes(message.type()) && message.text().includes('[Frametica]'))
          errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

async function setup(page, features, html, url = videoUrl) {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body>' + html + '</body></html>',
      });
    if (request.url().includes('/bfs/'))
      return route.fulfill({
        contentType: request.url().includes('.gif') ? 'image/gif' : 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: request.url().includes('.gif') ? gif : png,
      });
    return route.abort();
  });
  await page.goto(url);
  await page.evaluate((options) => {
    window.settings = { options, enabled: Object.fromEntries(Object.keys(options).map((id) => [id, true])) };
    window.GM_getValue = () => window.settings;
    window.GM_setValue = (_key, value) => {
      window.settings = value;
    };
    window.GM_registerMenuCommand = (_name, fn) => {
      window.openManager = fn;
      return 1;
    };
    window.opened = [];
    window.__INITIAL_STATE__ = {
      videoData: {
        bvid: 'BV1xx411c7mD',
        title: 'Example',
        pic: 'https://i0.hdslb.com/bfs/archive/demo.png',
        cid: 42,
        pages: [
          { page: 1, cid: 42 },
          { page: 3, cid: 44 },
        ],
      },
    };
    window.open = (...args) => window.opened.push(args);
    window.native = [];
    document.body.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (target) {
        event.preventDefault();
        window.native.push(target.dataset.action);
      }
    });
    window.downloaded = [];
    window.GM_download = ({ url, name, onload }) => {
      window.downloaded.push([url, name]);
      onload();
    };
  }, features);
  await page.addScriptTag({ path: script });
  await page.waitForFunction(() => !!window.openManager);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const openTool = async (page, name) => {
  await button(page, 'Frametica 工具').click();
  await button(page, name).click();
};
async function saved(page, trigger) {
  const download = page.waitForEvent('download');
  await trigger.click();
  const file = await download;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('Watch Later recognizes current and legacy video links only after explicit activation', async ({ page }) => {
  await setup(
    page,
    { 'bilibili-watchlater-links': { target: 'new' } },
    '<a data-action="current" href="/list/watchlater?bvid=BV1xx411c7mD&p=2&t=35&spm_id_from=x">Current</a>' +
      '<a data-action="old" href="/watchlater/#/av170001/p3">Legacy</a>' +
      '<a data-action="external" href="https://example.org/list/watchlater?aid=3">External</a>' +
      '<a data-action="invalid" href="/list/watchlater?bvid=notavideo">Invalid</a>' +
      '<a data-action="list" href="/watchlater/list">List</a>' +
      '<a data-action="other" href="/video/av123/">Other</a>',
    site + '/watchlater/list',
  );
  await expect(page).toHaveURL(site + '/watchlater/list');
  expect(await page.evaluate(() => window.opened)).toEqual([]);
  await page.getByText('Current').click();
  await page.getByText('Legacy').click();
  for (const name of ['External', 'Invalid', 'List', 'Other']) await page.getByText(name, { exact: true }).click();
  expect(await page.evaluate(() => window.opened)).toEqual([
    [videoUrl + '?p=2&t=35', '_blank', 'noopener,noreferrer'],
    [site + '/video/av170001/?p=3', '_blank', 'noopener,noreferrer'],
  ]);
  expect(await page.evaluate(() => window.native)).toEqual(['external', 'invalid', 'list', 'other']);
  await page.getByText('Current').dispatchEvent('click');
  expect(await page.evaluate(() => window.opened)).toHaveLength(2);
});

test('Watch Later queue stays put until the user asks for the regular video page', async ({ page }) => {
  const queue = site + '/list/watchlater?bvid=BV1xx411c7mD&p=3&t=18';
  await setup(page, { 'bilibili-watchlater-links': {} }, player, queue);
  await expect(page).toHaveURL(queue);
  await openTool(page, '普通播放页');
  await expect(page).toHaveURL(videoUrl + '?p=3&t=18');
});

const related =
  '<div id="reco_list"><div class="video-page-card-small"><div class="info"><a data-action="site" href="/video/av42/?p=2"><span class="title">Related</span></a>' +
  '<a data-action="profile" href="https://space.bilibili.com/123">Profile</a></div></div></div><a href="/video/av56" data-action="other">Outside</a>';

test('Related links handle recycled cards and only override plain clicks on playable sidebar links', async ({
  page,
}) => {
  await setup(page, { 'bilibili-related-links': { button: 'always' } }, related);
  const switchTab = button(page, '在当前标签页打开');
  await expect(switchTab).toHaveCount(1);
  const link = page.getByText('Related', { exact: true });
  await link.click({ modifiers: ['Control'] });
  await page.getByText('Profile').click();
  await page.getByText('Outside').click();
  await link.click();
  expect(await page.evaluate(() => window.native)).toEqual(['site', 'profile', 'other']);
  expect(await page.evaluate(() => window.opened)).toEqual([
    [site + '/video/av42/?p=2', '_blank', 'noopener,noreferrer'],
  ]);
  const anchor = page.locator('a[data-action=site]');
  await anchor.evaluate((el) => {
    el.href = 'https://example.com/video/av999';
  });
  await expect(switchTab).toHaveCount(0);
  await anchor.evaluate((el) => {
    el.href = '/bangumi/play/ep123';
  });
  await switchTab.click();
  await expect(page).toHaveURL(site + '/bangumi/play/ep123');
});

test('Related links keep site behavior and remove their secondary action on disable', async ({ page }) => {
  await setup(page, { 'bilibili-related-links': { mode: 'site' } }, related);
  await page.getByText('Related', { exact: true }).click();
  expect(await page.evaluate(() => window.native)).toEqual(['site']);
  await button(page, '在新标签页打开').click();
  expect(await page.evaluate(() => window.opened)).toEqual([
    [site + '/video/av42/?p=2', '_blank', 'noopener,noreferrer'],
  ]);
  await page.evaluate(() => window.openManager());
  await button(page, '推荐视频打开方式').click();
  await page.getByRole('switch', { name: '推荐视频打开方式' }).click();
  await button(page, '保存').click();
  await expect(page.locator('[data-frametica-opposite]')).toHaveCount(0);
});

test('Library tools invoke native controls once and never remove queued videos', async ({ page }) => {
  await setup(
    page,
    { 'bilibili-library-actions': {} },
    player +
      '<div class="video-toolbar-container"><button data-action="fav" class="video-fav">收藏</button></div>' +
      '<div class="video-tool-more-dropdown"><button data-action="later" class="video-watchlater">稍后再看</button></div>',
  );
  expect(await page.evaluate(() => window.native)).toEqual([]);
  await button(page, 'Frametica 工具').click();
  await button(page, '加入稍后再看').evaluate((element) => element.click());
  expect(await page.evaluate(() => window.native)).toEqual([]);
  await openTool(page, '收藏面板');
  await openTool(page, '加入稍后再看');
  expect(await page.evaluate(() => window.native)).toEqual(['fav', 'later']);
  await page.locator('.video-watchlater').evaluate((el) => {
    el.textContent = '移出稍后再看';
  });
  await openTool(page, '加入稍后再看');
  await expect(page.getByText('视频已在稍后再看列表。')).toBeVisible();
  expect(await page.evaluate(() => window.native)).toEqual(['fav', 'later']);
});

const album =
  '<div class="bili-dyn-list__item" data-did="54321"><div class="bili-dyn-item"><div class="bili-album">' +
  '<img src="' +
  first +
  '@32w_32h.webp"><img data-src="' +
  second +
  '@120w.webp"><img src="' +
  first.replace('i0', 'i2') +
  '@200w.webp">' +
  '<img src="https://i0.hdslb.com/bfs/face/abc.jpg"><img src="https://external.example/bfs/album/fake.png">' +
  '</div><div class="bili-dyn-item__footer"></div><bili-comments><img src="' +
  third +
  '"></bili-comments></div></div>';

function entries(bytes) {
  const output = [];
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const length = bytes.readUInt32LE(offset + 18);
    const nameSize = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + nameSize;
    output.push([bytes.toString('utf8', offset + 30, start), bytes.subarray(start, start + length)]);
    offset = start + length;
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(output.length);
  return output;
}

test('Gallery selects images, preserves original bytes in a ZIP and fetches missing images only on demand', async ({
  page,
}) => {
  await setup(page, { 'bilibili-post-images': {} }, album, 'https://t.bilibili.com/');
  let requested = 0;
  await page.route('https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=54321', (route) => {
    requested += 1;
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        code: 0,
        data: {
          item: {
            orig: {
              modules: {
                module_dynamic: {
                  major: { draw: { items: [{ src: first }, { src: third }, { src: 'file:///invalid' }] } },
                },
              },
            },
          },
        },
      },
    });
  });
  const trigger = button(page, '查看图集 (2)');
  await expect(trigger).toHaveCount(1);
  await trigger.click();
  const gallery = page.getByRole('dialog', { name: '动态与专栏图片' });
  await expect(gallery.getByRole('img', { name: '原图 1' })).toHaveAttribute('src', first);
  await page.keyboard.press('ArrowRight');
  await expect(gallery.getByRole('img', { name: '原图 2' })).toHaveAttribute('src', second);
  await button(gallery, '保存当前图片').click();
  expect(await page.evaluate(() => window.downloaded)).toEqual([[second, 'bilibili-54321-002.gif']]);
  const zip = await saved(page, button(gallery, '导出所选 ZIP'));
  expect(zip.name).toBe('bilibili-54321.zip');
  expect(entries(zip.bytes)).toEqual([
    ['bilibili-54321-001.png', png],
    ['bilibili-54321-002.gif', gif],
  ]);
  expect(requested).toBe(0);
  await gallery.getByRole('checkbox', { name: '选择第 1 张' }).uncheck();
  await button(gallery, '补全动态原图').click();
  await expect(gallery.getByText('补充了 1 张原图。')).toBeVisible();
  expect(requested).toBe(1);
  const links = await saved(page, button(gallery, '导出链接'));
  expect(links.bytes.toString()).toBe(second + '\n' + third + '\n');
  await page.keyboard.press('Escape');
  await expect(gallery).toHaveCount(0);
  await page.locator('.bili-album').evaluate((el) => {
    el.textContent = 'Reused';
  });
  await expect(trigger).toHaveCount(0);
});

test('Article images support lazy DOM content and link fallback when original bytes are unavailable', async ({
  page,
}) => {
  await setup(
    page,
    { 'bilibili-post-images': { single: true } },
    '<article class="article-holder"></article>',
    site + '/read/cv123',
  );
  await page.locator('.article-holder').evaluate((node, url) => {
    const img = document.createElement('img');
    img.dataset.src = url + '@128w.webp';
    node.append(img);
  }, third);
  await page.route(third, (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/html', body: 'Unavailable' }),
  );
  await button(page, '查看图集 (1)').click();
  await expect(button(page, '补全动态原图')).toHaveCount(0);
  await button(page, '导出所选 ZIP').click();
  await expect(page.getByRole('status')).toContainText('未生成 ZIP');
  const links = await saved(page, button(page, '导出链接'));
  expect(links.name).toBe('bilibili-cv123.txt');
  expect(links.bytes.toString()).toBe(third + '\n');
});
