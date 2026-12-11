import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const genericUrl = 'https://video.frametica.test/';
const youtubeUrl = 'https://www.youtube.com/watch?v=AAAAAAAAAAA';
const fixture = fileURLToPath(new URL('./fixtures/player.html', import.meta.url));
const movie = fileURLToPath(new URL('./fixtures/test-video.webm', import.meta.url));
const generic = fileURLToPath(new URL('../dist/frametica.user.js', import.meta.url));
const youtube = fileURLToPath(new URL('../dist/frametica.youtube.user.js', import.meta.url));

async function mockHost(page, origin) {
  await page.route(`${origin}/**`, (route) => {
    if (new URL(route.request().url()).pathname === '/test-video.webm') {
      return route.fulfill({ path: movie, contentType: 'video/webm' });
    }
    if (route.request().resourceType() === 'document') {
      return route.fulfill({ path: fixture, contentType: 'text/html' });
    }
    return route.abort();
  });
  await page.addInitScript(() => {
    window.frameticaMenus = new Map();
    window.GM_getValue = (key) => JSON.parse(localStorage.getItem(key) ?? 'null');
    window.GM_setValue = (key, data) => localStorage.setItem(key, JSON.stringify(data));
    window.GM_registerMenuCommand = (label, callback) => {
      window.frameticaMenus.set(label, callback);
      return label;
    };
    window.GM_unregisterMenuCommand = (id) => window.frameticaMenus.delete(id);
  });
}

async function mockThumbnails(page, onThumbnail = () => {}) {
  await page.route('https://i.ytimg.com/vi/**', async (route) => {
    const url = new URL(route.request().url());
    await onThumbnail(url);
    const width = url.pathname.endsWith('/maxresdefault.jpg') ? 120 : 640;
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="270"></svg>`,
    }).catch((error) => {
      if (!page.isClosed()) throw error;
    });
  });
}

async function navigateYouTube(page, id) {
  await page.evaluate((next) => {
    document.dispatchEvent(new Event('yt-navigate-start', { bubbles: true }));
    history.pushState({}, '', next ? `/watch?v=${next}` : '/');
    document.dispatchEvent(new Event('yt-navigate-finish', { bubbles: true }));
  }, id);
}

test('builds self-contained, differently scoped scripts from independent presets', async () => {
  const [generalScript, youtubeScript] = await Promise.all([readFile(generic, 'utf8'), readFile(youtube, 'utf8')]);
  for (const script of [generalScript, youtubeScript]) {
    expect(script.startsWith('// ==UserScript==\n')).toBeTruthy();
    expect(script).toContain('SPDX-License-Identifier: AGPL-3.0-only');
    expect(script).not.toMatch(/^\/\/ @require\b/m);
  }
  expect(generalScript).toContain('html5-player');
  expect(generalScript).not.toContain('youtube-player');
  expect(generalScript).toMatch(/^\/\/ @exclude\s+https:\/\/www.youtube.com\/\*/m);
  expect(youtubeScript).toContain('youtube-player');
  expect(youtubeScript).not.toContain('html5-player');
  expect(youtubeScript).toMatch(/^\/\/ @match\s+https:\/\/www.youtube.com\/\*/m);
});

test('generic build adjusts playback, exports a PNG, and reports unreadable frames', async ({ page }) => {
  await mockHost(page, new URL(genericUrl).origin);
  await page.goto(genericUrl);
  await page.addScriptTag({ path: generic });
  const floating = page.locator('[data-frametica-toolbar="floating"]');
  await expect(floating).toHaveCount(1);
  await floating.getByRole('button', { name: 'Increase speed' }).click();
  await expect(floating.locator('output')).toHaveText('1.25×');
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.25);
  await floating.getByRole('button', { name: 'Reset speed' }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1);

  const screenshot = floating.getByRole('button', { name: 'Save video frame' });
  const [download] = await Promise.all([page.waitForEvent('download'), screenshot.click()]);
  const png = await readFile(await download.path());
  expect(download.suggestedFilename()).toMatch(/^frametica-.*\.png$/);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([160, 90]);

  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = () => { throw new DOMException('Tainted canvas', 'SecurityError'); };
  });
  await screenshot.click();
  await expect(floating.getByRole('status', { name: 'Frametica feedback' }))
    .toHaveText('The browser prevents reading frames from this video.');
});

test('settings toggle only the dependent UI, roll back failed writes, and persist across loads', async ({ page }) => {
  await mockHost(page, new URL(genericUrl).origin);
  await page.goto(genericUrl);
  await page.addScriptTag({ path: generic });
  await expect(page.getByRole('button', { name: 'Frametica settings' })).toBeVisible();
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  const save = dialog.getByRole('button', { name: 'Save' });
  await dialog.getByLabel('Speed step').fill('0.5');
  await dialog.getByLabel('Video screenshots').uncheck();
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save video frame' })).toHaveCount(0);

  await page.reload();
  await page.addScriptTag({ path: generic });
  await page.getByRole('button', { name: 'Increase speed' }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.5);
  await expect(page.getByRole('button', { name: 'Save video frame' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Frametica settings' }).click();
  await page.evaluate(() => {
    window.savedGMSet = window.GM_setValue;
    window.GM_setValue = () => { throw new Error('Write failed'); };
  });
  await dialog.getByLabel('Video screenshots').check();
  await save.click();
  await expect(dialog.getByRole('alert')).toHaveText('Could not save settings.');
  await expect(page.getByRole('button', { name: 'Save video frame', includeHidden: true })).toHaveCount(0);
  await page.evaluate(() => { window.GM_setValue = window.savedGMSet; });
  await save.click();
  await expect(page.getByRole('button', { name: 'Save video frame' })).toBeEnabled();
});

test('YouTube uses semantic native slots, falls back during replacement, and follows the current video', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const left = page.locator('.ytp-left-controls [data-frametica-toolbar="native"]');
  const right = page.locator('.ytp-right-controls [data-frametica-toolbar="native"]');
  const floating = page.locator('[data-frametica-toolbar="floating"]');
  await expect(left.getByRole('button', { name: 'Increase speed' })).toBeVisible();
  await expect(right.getByRole('button', { name: 'Save video frame' })).toBeVisible();
  await expect(right.locator('xpath=following-sibling::*[1]')).toHaveClass('ytp-fullscreen-button');
  await expect(floating).toHaveCount(0);

  await page.locator('.ytp-right-controls').evaluate((node) => {
    window.nativeRight = node.cloneNode(false);
    window.nativeRight.append(node.querySelector('.ytp-fullscreen-button').cloneNode(true));
    node.remove();
  });
  await expect(floating.getByRole('button', { name: 'Save video frame' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Increase speed' })).toBeVisible();
  await page.locator('.controls').evaluate((node) => node.append(window.nativeRight));
  await expect(right.getByRole('button', { name: 'Save video frame' })).toBeVisible();
  await expect(floating).toHaveCount(0);

  await navigateYouTube(page, 'BBBBBBBBBBB');
  await page.locator('video').evaluate((old) => {
    window.oldVideo = old;
    old.replaceWith(old.cloneNode(true));
  });
  await left.getByRole('button', { name: 'Increase speed' }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.25);
  expect(await page.evaluate(() => window.oldVideo.playbackRate)).toBe(1);
  await expect(page.getByRole('button', { name: 'Save video frame' })).toHaveCount(1);
  await navigateYouTube(page, null);
  await expect(page.locator('[data-frametica-toolbar]')).toHaveCount(0);
});

test('YouTube opens and copies only the current video thumbnail after a slow previous lookup', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  let releasePrevious;
  let previousStarted;
  const release = new Promise((resolve) => { releasePrevious = resolve; });
  const started = new Promise((resolve) => { previousStarted = resolve; });
  await mockThumbnails(page, async (url) => {
    if (url.pathname.includes('AAAAAAAAAAA')) {
      previousStarted();
      await release;
    }
  });
  await page.addInitScript(() => {
    window.open = (url) => { window.openedThumbnail = String(url); return null; };
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value) => { window.copiedThumbnail = value; } },
    });
  });
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await started;
  await navigateYouTube(page, 'BBBBBBBBBBB');
  const open = page.getByRole('button', { name: 'Open video thumbnail' });
  await expect(open).toBeEnabled();
  releasePrevious();
  await open.click();
  await page.getByRole('button', { name: 'Copy video thumbnail link' }).click();
  const links = await page.evaluate(() => [window.openedThumbnail, window.copiedThumbnail]);
  expect(links).toEqual(Array(2).fill('https://i.ytimg.com/vi/BBBBBBBBBBB/sddefault.jpg'));
});
