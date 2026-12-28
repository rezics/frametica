import { expect, test as base } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const genericUrl = 'https://video.frametica.test/';
const youtubeUrl = 'https://www.youtube.com/watch?v=AAAAAAAAAAA';
const fixture = fileURLToPath(new URL('./fixtures/player.html', import.meta.url));
const movie = fileURLToPath(new URL('./fixtures/test-video.webm', import.meta.url));
const generic = fileURLToPath(new URL('../dist/frametica.user.js', import.meta.url));
const youtube = fileURLToPath(new URL('../dist/frametica.youtube.user.js', import.meta.url));
const bilibili = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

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

async function mockThumbnails(page, onThumbnail = async () => {}) {
  await page.route('https://i.ytimg.com/vi/**', async (route) => {
    const url = new URL(route.request().url());
    await onThumbnail(url);
    const width = url.pathname.endsWith('/maxresdefault.jpg') ? 120 : 640;
    await route
      .fulfill({
        contentType: 'image/svg+xml',
        headers: { 'access-control-allow-origin': '*' },
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="270"></svg>`,
      })
      .catch((error) => {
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
  const [generalScript, youtubeScript, bilibiliScript] = await Promise.all(
    [generic, youtube, bilibili].map((file) => readFile(file, 'utf8')),
  );
  for (const script of [generalScript, youtubeScript, bilibiliScript]) {
    expect(script.startsWith('// ==UserScript==\n')).toBeTruthy();
    expect(script).toContain('SPDX-License-Identifier: AGPL-3.0-only');
    expect(script).toContain('Lucide 0.545.0');
    expect(script).toMatch(/^\/\/ @description:zh-CN\s+.*[\u4e00-\u9fff]/m);
    expect(script).toContain('@grant        GM_addValueChangeListener');
    expect(script).toContain('@grant        GM_removeValueChangeListener');
    expect(script).toContain(`// @version      ${version}\n`);
    expect(script).not.toMatch(/^\/\/ @require\b/m);
  }
  expect(generalScript).toContain('html5-player');
  expect(generalScript).toContain('html5-web-fullscreen');
  expect(bilibiliScript).toContain('bilibili-player');
  expect(bilibiliScript).toContain('bilibili-danmaku');
  expect(bilibiliScript).toContain('@connect      api.bilibili.com');
  for (const script of [generalScript, youtubeScript]) expect(script).not.toContain('bilibili-danmaku');
  for (const script of [bilibiliScript, youtubeScript]) expect(script).not.toContain('html5-web-fullscreen');
  for (const host of ['www', 't', 'space', 'live']) {
    const match = `https://${host}.bilibili.com/*`;
    expect(generalScript).toContain('// @exclude      ' + match);
    expect(bilibiliScript).toContain('// @match        ' + match);
  }
  expect(generalScript).not.toContain('youtube-player');
  expect(generalScript).not.toContain('@grant        GM_download');
  expect(youtubeScript).toContain('@grant        GM_download');
  expect(generalScript).toMatch(/^\/\/ @exclude\s+https:\/\/www.youtube.com\/\*/m);
  expect(youtubeScript).toContain('youtube-player');
  expect(youtubeScript).not.toContain('html5-player');
  expect(youtubeScript).not.toContain('toolbar-renderer');
  expect(youtubeScript).toMatch(/^\/\/ @match\s+https:\/\/www.youtube.com\/\*/m);
});

test('discovered native plugin owns fullscreen state and cleans up on disable', async ({ page }) => {
  await mockHost(page, new URL(genericUrl).origin);
  await page.goto(genericUrl);
  await page.evaluate(() =>
    window.GM_setValue('frametica:default:settings:v1', { enabled: { 'html5-web-fullscreen': true } }),
  );
  await page.addScriptTag({ path: generic });
  const expanded = page.locator('video[data-frametica-expanded]');
  await expect(page.locator('[data-frametica-toolbar]')).toBeVisible();
  await page.keyboard.press('w');
  await expect(expanded).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(expanded).toHaveCount(0);
  await page.keyboard.press('w');
  await expect(expanded).toBeVisible();
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  await dialog.getByRole('button', { name: 'Web fullscreen', exact: true }).click();
  await dialog.getByRole('switch', { name: 'Web fullscreen' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(expanded).toHaveCount(0);
  await page.keyboard.press('w');
  await expect(expanded).toHaveCount(0);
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

  const screenshot = floating.getByRole('button', { name: 'Capture video frame' });
  await screenshot.click();
  await page.getByRole('img', { name: 'Screenshot at 0:00.00' }).hover({ position: { x: 12, y: 12 } });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save screenshot', exact: true }).click(),
  ]);
  const png = await readFile(await download.path());
  expect(download.suggestedFilename()).toMatch(/^frametica-.*\.png$/);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([160, 90]);

  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = () => {
      throw new DOMException('Tainted canvas', 'SecurityError');
    };
  });
  await screenshot.click();
  await expect(floating.getByRole('status', { name: 'Frametica feedback' })).toHaveText(
    'The browser prevents reading frames from this video.',
  );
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
  await dialog.getByRole('button', { name: 'Tools', exact: true }).click();
  await dialog.getByRole('switch', { name: 'Video screenshots' }).click();
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Capture video frame' })).toHaveCount(0);

  await page.reload();
  await page.addScriptTag({ path: generic });
  await page.getByRole('button', { name: 'Increase speed' }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.5);
  await expect(page.getByRole('button', { name: 'Capture video frame' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Frametica settings' }).click();
  await dialog.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.evaluate(() => {
    window.savedGMSet = window.GM_setValue;
    window.GM_setValue = () => {
      throw new Error('Write failed');
    };
  });
  await dialog.getByRole('switch', { name: 'Video screenshots' }).click();
  await save.click();
  await expect(dialog.getByRole('alert')).toHaveText('Could not save settings.');
  await expect(page.getByRole('button', { name: 'Capture video frame', includeHidden: true })).toHaveCount(0);
  await page.evaluate(() => {
    window.GM_setValue = window.savedGMSet;
  });
  await save.click();
  await expect(page.getByRole('button', { name: 'Capture video frame' })).toBeEnabled();
});

test('YouTube shortcut defaults toggle web fullscreen and open the playlist chooser', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await page.goto(youtubeUrl);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<input aria-label="Comment">
       <ytd-watch-metadata><div id="actions"><button-view-model>
         <button type="button">Save to playlist</button>
       </button-view-model></div></ytd-watch-metadata>
       <dialog aria-label="Save to playlist"><button type="button">Watch later</button></dialog>`,
    );
    const chooser = document.querySelector('dialog');
    const model = document.querySelector('button-view-model');
    model.data = { iconName: 'PLAYLIST_ADD', onTap: { serialCommand: { commands: [] } } };
    model.querySelector('button').addEventListener('click', () => chooser.showModal());
  });
  await page.addScriptTag({ path: youtube });
  const player = page.locator('#movie_player');
  const fullscreen = page.getByRole('button', { name: 'Web fullscreen', exact: true });
  await expect(fullscreen).toBeVisible();
  const comment = page.getByRole('textbox', { name: 'Comment' });
  await comment.press('w');
  await expect(comment).toHaveValue('w');
  await expect(player).not.toHaveAttribute('data-frametica-web-fullscreen');
  await comment.evaluate((input) => input.blur());

  await page.keyboard.press('w');
  await expect(player).toHaveAttribute('data-frametica-web-fullscreen');
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  await expect(page.getByRole('dialog', { name: 'Frametica settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Frametica settings' })).toHaveCount(0);
  await expect(player).toHaveAttribute('data-frametica-web-fullscreen');
  await page.keyboard.press('Escape');
  await expect(fullscreen).toBeVisible();
  await page.keyboard.press('w');
  await page.keyboard.press('w');
  await expect(fullscreen).toBeVisible();

  const chooser = page.getByRole('dialog', { name: 'Save to playlist' });
  await page.keyboard.press('s');
  await expect(chooser).toHaveCount(0);
  await page.evaluate(() => {
    const model = document.querySelector('button-view-model');
    model.data.onTap.serialCommand.commands.push({
      innertubeCommand: {
        showSheetCommand: { panelLoadingStrategy: { requestTemplate: { panelId: 'PAadd_to_playlist' } } },
      },
    });
  });
  await page.keyboard.press('s');
  await expect(chooser).toBeVisible();
  await expect(chooser.getByRole('button', { name: 'Watch later' })).toBeVisible();
});

test('YouTube shortcut settings add aliases, block conflicts, and disable or restore native keys', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await page.addInitScript(() => {
    window.playerKeys = [];
    document.addEventListener('keydown', (event) => {
      if (event.key === 'k' || event.key === ' ') window.playerKeys.push([event.key, event.isTrusted]);
    });
  });
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  const playPause = dialog.getByRole('group', { name: 'Play / pause', exact: true });
  const playerKeys = () => page.evaluate(() => window.playerKeys);
  async function openShortcuts() {
    await expect.poll(() => page.evaluate(() => window.frameticaMenus.has('Frametica settings'))).toBe(true);
    await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
    await dialog.getByRole('button', { name: 'Shortcuts', exact: true }).click();
  }
  async function save() {
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }

  await expect(page.getByRole('button', { name: 'Web fullscreen', exact: true })).toBeVisible();
  await page.keyboard.press('k');
  expect(await playerKeys()).toEqual([['k', true]]);
  await openShortcuts();
  await playPause.getByRole('button', { name: 'Add key' }).click();
  await page.keyboard.press('w');
  await expect(dialog.getByRole('alert')).toContainText('W is already assigned to Web fullscreen');
  await page.keyboard.press('z');
  await expect(playPause.getByRole('button', { name: 'Change Z' })).toBeVisible();
  await playPause.getByRole('switch', { name: 'Enable K', exact: true }).click();
  const nativeFullscreen = dialog.getByRole('group', { name: 'YouTube fullscreen', exact: true });
  await nativeFullscreen.getByRole('button', { name: 'Change F' }).click();
  await page.keyboard.press('q');
  await expect(nativeFullscreen.getByRole('button', { name: 'Change Q' })).toBeVisible();
  await save();

  await page.reload();
  await page.addScriptTag({ path: youtube });
  await expect(page.getByRole('button', { name: 'Web fullscreen', exact: true })).toBeVisible();
  await page.evaluate(() => {
    const player = document.getElementById('movie_player');
    player.addEventListener('keydown', (event) => {
      if (event.key === 'f') void player.requestFullscreen();
    });
  });
  const player = page.locator('#movie_player');
  await player.evaluate((node) => {
    node.tabIndex = -1;
    node.focus();
  });
  await page.keyboard.press('f');
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await page.keyboard.press('q');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('movie_player');
  await page.evaluate(() => document.exitFullscreen());
  await page.keyboard.press('k');
  await page.keyboard.press('z');
  await page.keyboard.press('Space');
  expect(await playerKeys()).toEqual([
    ['k', false],
    [' ', true],
  ]);
  await openShortcuts();
  await expect(playPause.getByRole('switch', { name: 'Enable K', exact: true })).not.toBeChecked();
  await playPause.getByRole('switch', { name: 'Enable shortcuts for Play / pause' }).click();
  await save();
  await page.keyboard.press('z');
  await page.keyboard.press('Space');
  expect(await playerKeys()).toHaveLength(2);
  await openShortcuts();
  await playPause.getByRole('button', { name: 'Reset', exact: true }).click();
  await save();
  await page.keyboard.press('k');
  await page.keyboard.press('z');
  expect(await playerKeys()).toEqual([
    ['k', false],
    [' ', true],
    ['k', true],
  ]);
});

test('the gallery keeps newest screenshots first and supports seek, copy, remove and batch saving', async ({
  page,
}) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async (items) => {
          const png = await items[0].getType('image/png');
          window.copiedScreenshotSize = png.size;
        },
      },
    }),
  );
  await page.addScriptTag({ path: youtube });
  const capture = page.getByRole('button', { name: 'Capture video frame', exact: true });
  await expect(capture).toBeEnabled();
  const video = page.locator('video');
  await video.evaluate((element) => {
    let timeline = 0;
    Object.defineProperty(element, 'currentTime', {
      get: () => timeline,
      set: (seconds) => {
        timeline = seconds;
      },
    });
  });
  async function seek(time) {
    await video.evaluate((element, seconds) => {
      element.currentTime = seconds;
    }, time);
  }
  await seek(0.15);
  await capture.click();
  const panel = page.getByRole('region', { name: 'Screenshots' });
  const frames = panel.getByRole('listitem');
  await expect(frames).toHaveCount(1);
  await seek(0.65);
  await capture.click();
  await expect(frames).toHaveCount(2);
  const galleryHost = page.locator('[data-frametica-frame-gallery]');
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('movie_player');
  await expect(galleryHost).toHaveCount(0);
  await page.evaluate(() => document.exitFullscreen());
  await expect(frames).toHaveCount(2);
  await expect(frames.first().locator('.fm-frame-overlay')).toHaveCSS('opacity', '0');
  await frames.first().hover({ position: { x: 12, y: 12 } });
  await expect(frames.first().locator('.fm-frame-overlay')).toHaveCSS('opacity', '1');
  await expect(frames.first().getByRole('button', { name: 'Jump to 0:00.65', exact: true })).toBeVisible();
  await expect(frames.last().getByRole('button', { name: 'Jump to 0:00.15', exact: true })).toBeVisible();
  expect((await panel.boundingBox()).y).toBe(16);
  await frames.last().hover({ position: { x: 12, y: 12 } });
  await frames.last().getByRole('button', { name: 'Jump to 0:00.15', exact: true }).click();
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeCloseTo(0.15, 2);
  await frames.first().hover({ position: { x: 12, y: 12 } });
  const copy = frames.first().getByRole('button', { name: 'Copy screenshot', exact: true });
  await copy.hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await copy.click();
  await expect.poll(() => page.evaluate(() => window.copiedScreenshotSize ?? 0)).toBeGreaterThan(0);
  await panel.getByRole('button', { name: 'Collapse screenshots' }).click();
  await page.getByRole('button', { name: 'Web fullscreen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Exit web fullscreen', exact: true })).toBeVisible();
  await expect(galleryHost).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show screenshots' }).click();
  const [archive] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: 'Save all', exact: true }).click(),
  ]);
  expect(archive.suggestedFilename()).toBe('frametica-screenshots.zip');
  const zip = await readFile(await archive.path());
  const count = zip.readUInt16LE(zip.length - 12);
  expect(count).toBe(2);
  expect(zip.readUInt32LE(0)).toBe(0x04034b50);
  const nameLength = zip.readUInt16LE(26);
  expect(zip.subarray(30, 30 + nameLength).toString()).toMatch(/-2\.png$/);
  expect(zip.subarray(31 + nameLength, 34 + nameLength).toString()).toBe('PNG');
  await frames.first().hover({ position: { x: 12, y: 12 } });
  await frames.first().getByRole('button', { name: 'Remove screenshot', exact: true }).click();
  await expect(frames).toHaveCount(1);
  await panel.getByRole('button', { name: 'Discard all', exact: true }).click();
  await expect(panel).toHaveCount(0);
});

test('exact advanced speeds stay in sync and native Back releases the width before closing', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'YouTube settings' }).click();
  const popup = page.locator('#native-player-settings');
  const summary = popup.locator('#show-speed .ytp-menuitem-content');
  const width = (await popup.boundingBox()).width;
  await popup.getByRole('button', { name: 'Playback speed', exact: true }).click();
  const more = popup.getByRole('button', { name: 'Advanced Mode', exact: true });
  await more.click();
  const editor = popup.getByRole('group', { name: 'Advanced playback speed' });
  await editor.getByRole('button', { name: 'Add speed' }).click();
  const field = editor.getByRole('spinbutton', { name: 'New playback speed' });
  await field.fill('1.63');
  await field.press('Enter');
  await editor.getByRole('button', { name: 'Play at 1.63×', exact: true }).click();
  expect(await page.evaluate(() => window.nativePlayerRequestedRate)).toBe(1.63);
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.63);
  await expect(summary).toHaveText('1.63×');
  await editor.getByRole('button', { name: 'Native Mode', exact: true }).click();
  const slider = popup.getByRole('slider', { name: 'YouTube speed slider' });
  await expect(slider).toHaveValue('1.63');
  await expect(slider).toHaveAttribute('aria-valuetext', '1.63');
  await expect(popup.locator('.ytp-speedslider-text')).toHaveText('1.63x');
  await slider.evaluate((input) => {
    input.value = '1.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(summary).toHaveText('1.5×');
  await more.click();
  await expect(editor.getByRole('button', { name: 'Play at 1.5×', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await editor.getByRole('button', { name: 'Play at 3×', exact: true }).click();
  await expect.poll(async () => (await popup.boundingBox()).width).toBeLessThan(width - 40);
  await page.evaluate(() => {
    window.keepClosingSpeedPanel = true;
  });
  await popup.getByRole('button', { name: 'Back to previous menu' }).click();
  expect(await page.evaluate(() => window.nativeMenuWidthOnBack)).toBe(width);
  await expect(popup.getByRole('button', { name: 'Quality' })).toBeVisible();
  await expect(editor).toHaveCount(0);
  await expect(summary).toHaveText('3×');
  await page.evaluate(() => window.finishClosingSpeedPanel());
  await popup.getByRole('button', { name: 'Playback speed', exact: true }).click();
  await expect(slider).toHaveValue('3');
  await expect(slider).toHaveAttribute('aria-valuetext', '3.00');
});

test('YouTube keeps native speeds by default and prepends capture in the right controls', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const group = page.locator('.ytp-right-controls-left');
  const capture = group.getByRole('button', { name: 'Capture video frame' });
  await expect(group.locator(':scope > :first-child')).toHaveAttribute('aria-label', 'Capture video frame');
  await expect(capture).toHaveClass(/\bytp-button\b/);
  const webFullscreen = page.getByRole('button', { name: 'Web fullscreen', exact: true });
  const iconBox = (button) =>
    button.locator('svg').evaluate((svg) => {
      const icon = svg.getBoundingClientRect();
      const control = svg.parentElement.getBoundingClientRect();
      return [icon.width, icon.height, icon.x - control.x, icon.y - control.y];
    });
  const nativeIcon = await iconBox(page.getByRole('button', { name: 'Full screen', exact: true }));
  expect(await iconBox(capture)).toEqual(nativeIcon);
  expect(await iconBox(webFullscreen)).toEqual(nativeIcon);
  await capture.hover();
  const tooltip = page.locator('#movie_player .frametica-player-tooltip');
  await expect(tooltip).toHaveText('Capture video frame');
  await expect(tooltip).toHaveCSS('opacity', '1');
  await webFullscreen.hover();
  await expect(tooltip).toHaveText('Web fullscreen');
  await expect(tooltip).toHaveCSS('opacity', '1');
  await expect(page.locator('[data-frametica-toolbar]')).toHaveCount(0);
  await expect(page.locator('.ytp-left-controls button')).toHaveCount(1);
  await page.getByRole('button', { name: 'YouTube settings' }).click();
  await page.getByRole('button', { name: 'Playback speed' }).click();
  const editor = page.getByRole('group', { name: 'Advanced playback speed' });
  const native = page.getByRole('slider', { name: 'YouTube speed slider' });
  await expect(native).toBeVisible();
  await expect(editor).toBeHidden();
  const more = page.getByRole('button', { name: 'Advanced Mode', exact: true });
  const button = await more.boundingBox();
  const popup = page.locator('#native-player-settings');
  const normalSize = await popup.boundingBox();
  expect(button.height).toBeGreaterThanOrEqual(48);
  expect(button.width).toBeGreaterThan(normalSize.width * 0.85);
  await more.click();
  await expect(editor).toBeVisible();
  await expect(native).toBeHidden();
  const back = editor.getByRole('button', { name: 'Native Mode', exact: true });
  await expect(back).toHaveClass(/frametica-speed-mode-button/);
  expect((await back.boundingBox()).height).toBe(button.height);
  await expect.poll(async () => (await popup.boundingBox()).width).toBeLessThan(normalSize.width - 40);
  await expect.poll(async () => (await popup.boundingBox()).height).toBeGreaterThan(normalSize.height + 40);
  await expect(popup).toHaveCSS('transition-property', 'width, height');
  await editor.getByRole('button', { name: 'Play at 3×', exact: true }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 3);
  await back.click();
  await expect(native).toBeVisible();
  await expect.poll(async () => (await popup.boundingBox()).width).toBeCloseTo(normalSize.width);
  await page.getByRole('button', { name: 'Back to previous menu' }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByRole('button', { name: 'Quality' })).toBeVisible();

  await navigateYouTube(page, 'BBBBBBBBBBB');
  await group.evaluate((node) => node.replaceWith(node.cloneNode(true)));
  await page.locator('video').evaluate((old) => {
    window.oldVideo = old;
    old.replaceWith(old.cloneNode(true));
  });
  await page.getByRole('button', { name: 'Playback speed' }).click();
  await expect(native).toBeVisible();
  await page.getByRole('button', { name: 'Advanced Mode' }).click();
  await editor.getByRole('button', { name: 'Play at 1.25×', exact: true }).click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.25);
  expect(await page.evaluate(() => window.oldVideo.playbackRate)).toBe(3);
  await expect(capture).toHaveCount(1);
  await navigateYouTube(page, null);
  await expect(capture).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Frametica tools', exact: true })).toBeHidden();
});

test('the Subtitle tab keeps the native timeline tabs and exports WebVTT', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const trigger = page.getByRole('button', { name: 'Frametica tools', exact: true });
  await expect(trigger).toBeVisible();
  expect((await trigger.boundingBox()).x).toBeGreaterThan(page.viewportSize().width - 40);
  const native = page.locator('#native-transcript-panel');
  const original = native.locator('#fixture-transcript');
  const transcriptTab = native.getByRole('tab', { name: 'Transcript', exact: true });
  const subtitleTab = native.getByRole('tab', { name: 'Subtitle', exact: true });
  await page.getByRole('button', { name: 'Show transcript', exact: true }).click();
  await expect(transcriptTab).toHaveAttribute('aria-selected', 'true');
  await expect(subtitleTab).toHaveAttribute('aria-selected', 'false');
  await expect(original.getByText('First & second.', { exact: true })).toBeVisible();
  await expect(native.getByRole('tabpanel', { name: 'Subtitle' })).toBeHidden();
  const close = native.getByRole('button', { name: 'Close native transcript' });
  await close.click();
  await expect(native.locator('[data-frametica-subtitle-panel]')).toHaveCount(0);
  await page.evaluate(() => {
    document.querySelector('#transcript').addEventListener(
      'click',
      () => {
        const panel = document.querySelector('#native-transcript-panel');
        const tabBar = panel.querySelector('[role="tablist"]');
        const replacement = tabBar.cloneNode(true);
        replacement.setAttribute('data-redrawn', '');
        const observer = new MutationObserver(() => {
          if (!panel.hasAttribute('data-frametica-subtitle-open')) return;
          observer.disconnect();
          tabBar.replaceWith(replacement);
        });
        observer.observe(panel, { attributeFilter: ['data-frametica-subtitle-open'] });
      },
      { once: true },
    );
  });
  await trigger.click();
  await page.getByRole('button', { name: 'View subtitles' }).click();
  await expect(native.getByRole('tablist')).toHaveAttribute('data-redrawn', '');
  expect(await native.getAttribute('target-id')).toBeNull();
  const subtitlePane = native.getByRole('tabpanel', { name: 'Subtitle' });
  await expect(subtitleTab).toHaveAttribute('aria-selected', 'true');
  await expect(transcriptTab).toHaveAttribute('aria-selected', 'false');
  await expect(original).toBeHidden();
  await expect(subtitlePane.getByText('First & second.', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Frametica tools' })).toBeHidden();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    subtitlePane.getByRole('button', { name: 'Download subtitles', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('captions-AAAAAAAAAAA.vtt');
  expect(await readFile(await download.path(), 'utf8')).toContain(
    'WEBVTT\n\n00:00:12.000 --> 00:00:15.000\nFirst &amp; second.',
  );
  await native.getByRole('tab', { name: 'Chapters' }).click();
  await expect(native.getByText('Introduction', { exact: true })).toBeVisible();
  await expect(subtitlePane).toBeHidden();
  await transcriptTab.click();
  await expect(original.getByText('First & second.', { exact: true })).toBeVisible();
  await close.click();
  await expect(native.locator('[data-frametica-subtitle-panel]')).toHaveCount(0);
});

test('About identifies the running script at the bottom of the settings sidebar', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await expect(page.locator('html')).toHaveAttribute('data-frametica-version', version);
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  const about = nav.getByRole('button', { name: 'About', exact: true });
  const tools = await nav.getByRole('button', { name: 'Tools', exact: true }).boundingBox();
  expect((await about.boundingBox()).y).toBeGreaterThan(tools.y + tools.height);
  await about.click();
  await expect(dialog.getByRole('heading', { name: 'About', exact: true })).toBeVisible();
  await expect(dialog.getByText('Frametica for YouTube', { exact: true })).toBeVisible();
  await expect(dialog.getByText(version, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test('subtitle tools follow playback in both directions and export its fetched text', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.route('https://www.youtube.com/api/timedtext?**', (route) => {
    const language = new URL(route.request().url()).searchParams.get('lang');
    if (route.request().headers()['x-fixture-player'] !== 'playback') return route.fulfill({ status: 200, body: '' });
    if (language === 'fr') return route.fulfill({ status: 200, body: '' });
    if (language === 'de')
      return route.fulfill({
        contentType: 'text/xml',
        body: '<timedtext><body><p t="1200" d="2000"><s>Guten Tag</s></p></body></timedtext>',
      });
    return route.fulfill({
      json: { events: [{ tStartMs: 1200, dDurationMs: 2000, segs: [{ utf8: language === 'es' ? 'Hola' : 'Hello' }] }] },
    });
  });
  await page.goto(youtubeUrl);
  await page.evaluate(() => {
    const player = document.getElementById('movie_player');
    const captions = [
      ['en', 'English'],
      ['es', 'Spanish'],
      ['de', 'German'],
      ['fr', 'French'],
    ];
    const nativeTracks = captions.map(([languageCode]) => ({ languageCode }));
    window.playbackLanguage = 'es';
    window.loadedByPlayer = {};
    player.getOption = (_module, key) =>
      key === 'tracklist' ? nativeTracks : { languageCode: window.playbackLanguage };
    player.setOption = (_module, key, value) => {
      if (key === 'track') window.playbackLanguage = value.languageCode;
      const language = window.playbackLanguage;
      const address = '/api/timedtext?v=AAAAAAAAAAA&lang=' + language;
      if (language === 'de') {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', address);
        xhr.setRequestHeader('X-Fixture-Player', 'playback');
        xhr.addEventListener('load', () => {
          window.loadedByPlayer[language] = xhr.responseText;
        });
        xhr.send();
      } else {
        void fetch(address, { headers: { 'X-Fixture-Player': 'playback' } })
          .then((response) => response.text())
          .then((text) => {
            window.loadedByPlayer[language] = text;
          });
      }
    };
    player.getPlayerResponse = () => ({
      videoDetails: { videoId: 'AAAAAAAAAAA' },
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: captions.map(([languageCode, simpleText]) => ({
            languageCode,
            name: { simpleText },
            baseUrl: '/api/timedtext?v=AAAAAAAAAAA&lang=' + languageCode,
          })),
        },
      },
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copiedCaption = value;
        },
      },
    });
  });
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'Show transcript', exact: true }).click();
  const transcript = page.locator('#native-transcript-panel');
  const nativeSearch = transcript.getByRole('textbox', { name: 'Search transcript' });
  await nativeSearch.fill('Third line');
  await expect(transcript.getByText('First & second.', { exact: true })).toBeHidden();
  const subtitleTab = transcript.getByRole('tab', { name: 'Subtitle', exact: true });
  await subtitleTab.click();
  const tools = transcript.getByRole('tabpanel', { name: 'Subtitle' });
  const select = tools.getByRole('combobox', { name: 'Subtitle language' });
  await expect(select).toHaveText('Spanish');
  const actionHeights = await tools
    .locator('.fm-transcript-actions > button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
  expect(actionHeights).toEqual([32, 32, 32, 32]);
  const list = tools.getByRole('list', { name: 'Subtitle cues' });
  await expect(list).toContainText('Hola');
  await select.click();
  await expect(page.getByRole('option', { name: 'Current selection' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const search = tools.getByRole('searchbox', { name: 'Search subtitles' });
  await search.fill('Hello');
  await expect(list).toBeHidden();
  await expect(tools.getByText('No matching subtitles.')).toBeVisible();
  await search.fill('HOLA');
  await expect(list).toBeVisible();
  await search.fill('');
  await page.locator('video').evaluate((video) => {
    Object.defineProperty(video, 'currentTime', { value: 1.5 });
    video.dispatchEvent(new Event('timeupdate'));
  });
  await expect(list.getByRole('button', { name: /Hola/ })).toHaveAttribute('aria-current', 'true');
  await tools.getByRole('button', { name: 'Copy text' }).click();
  expect(await page.evaluate(() => window.copiedCaption)).toBe('Hola');
  const format = tools.getByRole('combobox', { name: 'Subtitle download format' });
  await format.click();
  await page.getByRole('option', { name: 'SubRip (.srt)' }).click();
  const save = tools.getByRole('button', { name: 'Download subtitles', exact: true });
  const [srt] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(srt.suggestedFilename()).toBe('captions-AAAAAAAAAAA-es.srt');
  expect(await readFile(await srt.path(), 'utf8')).toBe('1\n00:00:01,200 --> 00:00:03,200\nHola\n');
  await select.click();
  await page.getByRole('option', { name: 'German', exact: true }).click();
  await expect(select).toHaveText('German');
  await expect(list).toContainText('Guten Tag');
  expect(await page.evaluate(() => window.playbackLanguage)).toBe('de');
  expect(await page.evaluate(() => window.loadedByPlayer.de)).toContain('<s>Guten Tag</s>');
  await page.evaluate(() =>
    document.getElementById('movie_player').setOption('captions', 'track', { languageCode: 'en' }),
  );
  await expect(select).toHaveText('English');
  await expect(list).toContainText('Hello');
  await format.click();
  await page.getByRole('option', { name: 'Plain text (.txt)' }).click();
  const [txt] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(txt.suggestedFilename()).toBe('captions-AAAAAAAAAAA-en.txt');
  expect(await readFile(await txt.path(), 'utf8')).toBe('Hello\n');
  await select.click();
  await page.getByRole('option', { name: 'French', exact: true }).click();
  await expect(select).toHaveText('French');
  await expect(tools.getByRole('status')).toContainText('subtitle text has not arrived yet', { timeout: 7500 });
  await expect(save).toBeDisabled();
  expect(await page.evaluate(() => window.playbackLanguage)).toBe('fr');
  await expect(select).toHaveText('French');
  await transcript.getByRole('tab', { name: 'Transcript', exact: true }).click();
  await expect(nativeSearch).toHaveValue('Third line');
  await expect(transcript.getByText('Third line.', { exact: true })).toBeVisible();
});

test('closing the dock with X or the launcher immediately tucks the box back in', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const launcher = page.getByRole('button', { name: 'Frametica tools', exact: true });
  const panel = page.getByRole('region', { name: 'Frametica tools' });
  const { width, height } = page.viewportSize();
  const position = () => launcher.boundingBox().then((box) => box.x);
  await launcher.click();
  await panel.getByRole('button', { name: 'Close Frametica tools' }).click();
  await expect(panel).toBeHidden();
  await expect.poll(position).toBeCloseTo(width - 20);
  await page.mouse.move(width - 2, height / 2);
  await expect.poll(position).toBeCloseTo(width - 40);
  await launcher.click();
  await expect(panel).toBeVisible();
  await launcher.click();
  await expect(panel).toBeHidden();
  await expect.poll(position).toBeCloseTo(width - 20);
});

test('the right tools launcher slides out only in normal mode, including through fullscreen transitions', async ({
  page,
}) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const dock = page.locator('[data-frametica-tools]');
  const launcher = page.getByRole('button', { name: 'Frametica tools', exact: true });
  const player = page.locator('#movie_player');
  const { width, height } = page.viewportSize();
  await expect(launcher).toBeVisible();
  await expect.poll(async () => (await launcher.boundingBox()).x).toBeCloseTo(width - 20);
  await page.mouse.move(width - 3, height / 2);
  await expect.poll(async () => (await launcher.boundingBox()).x).toBeCloseTo(width - 40);
  await page.mouse.move(width - 100, height / 2);
  await expect.poll(async () => (await launcher.boundingBox()).x).toBeCloseTo(width - 20);
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Frametica tools' });
  await expect(panel).toBeVisible();
  const panelRect = await panel.boundingBox();
  expect(panelRect.x + panelRect.width).toBeLessThan((await launcher.boundingBox()).x);

  const theater = player.getByRole('button', { name: 'Theater mode' });
  await theater.click();
  await expect(dock).toHaveCount(0);
  await theater.click();
  await expect(launcher).toBeVisible();
  await expect(panel).toBeHidden();

  await player.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('movie_player');
  await expect(dock).toHaveCount(0);
  await page.evaluate(() => document.exitFullscreen());
  await expect(launcher).toBeVisible();

  await page.evaluate(() => {
    const videoPlayer = document.querySelector('#movie_player');
    window.frameticaResizeWidths = [];
    window.addEventListener('resize', () => window.frameticaResizeWidths.push(videoPlayer.clientWidth));
  });

  const web = player.getByRole('button', { name: 'Web fullscreen', exact: true });
  await expect(web.locator('+ .ytp-fullscreen-button')).toHaveCount(1);
  await web.click();
  await expect(dock).toHaveCount(0);
  await expect(player.getByRole('button', { name: 'Exit web fullscreen' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  expect(await player.boundingBox()).toEqual({ x: 0, y: 0, width, height });
  expect(await page.evaluate(() => window.frameticaResizeWidths.at(-1))).toBe(width);
  await page.keyboard.press('Escape');
  await expect(launcher).toBeVisible();
  expect((await player.boundingBox()).width).toBe(480);
  expect(await page.evaluate(() => window.frameticaResizeWidths.at(-1))).toBe(480);

  await theater.click();
  await web.click();
  await expect(player.getByRole('button', { name: 'Exit web fullscreen' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dock).toHaveCount(0);
  await theater.click();
  await expect(launcher).toBeVisible();
});

test('advanced default and custom speeds persist, while disabling restores native YouTube', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'YouTube settings' }).click();
  await page.getByRole('button', { name: 'Playback speed' }).click();
  await page.getByRole('button', { name: 'Advanced Mode' }).click();
  const editor = page.getByRole('group', { name: 'Advanced playback speed' });
  const field = editor.getByRole('spinbutton', { name: 'New playback speed' });
  const add = editor.getByRole('button', { name: 'Add speed' });
  await expect(field).toBeHidden();
  await expect(editor.locator('button[type="submit"]')).toHaveCount(0);
  await add.click();
  await expect(field).toBeFocused();
  await field.fill('5');
  await field.press('Escape');
  await expect(field).toBeHidden();
  await expect(add).toBeFocused();
  await expect(editor.getByRole('button', { name: 'Play at 5×', exact: true })).toHaveCount(0);
  await add.click();
  await field.fill('1.337');
  await field.press('Enter');
  const newSpeed = editor.getByRole('button', { name: 'Play at 1.337×', exact: true });
  await expect(field).toBeHidden();
  await expect(newSpeed).toBeFocused();
  await newSpeed.click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.337);
  await editor.getByRole('button', { name: 'Remove 0.75×', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Play at 0.75×', exact: true })).toHaveCount(0);
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  const settings = page.getByRole('dialog', { name: 'Frametica settings' });
  await expect(settings.locator('select')).toHaveCount(0);
  const speedMode = settings.getByRole('combobox', { name: 'Default playback speed panel' });
  await speedMode.click();
  await page.getByRole('option', { name: 'Advanced', exact: true }).click();
  await expect(speedMode).toHaveText('Advanced');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.reload();
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'YouTube settings' }).click();
  await page.getByRole('button', { name: 'Playback speed' }).click();
  await expect(editor).toBeVisible();
  await expect(page.getByRole('slider', { name: 'YouTube speed slider' })).toBeHidden();
  await expect(editor.getByRole('button', { name: 'Play at 1.337×', exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Play at 0.75×', exact: true })).toHaveCount(0);
  await page.evaluate(() => window.frameticaMenus.get('Frametica settings')());
  await page.getByRole('switch', { name: 'Playback speed controls' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('slider', { name: 'YouTube speed slider' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Advanced Mode' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Capture video frame' })).toBeVisible();
});

test('settings and the box launcher share a theme, and Escape restores the settings trigger', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  const launcher = page.getByRole('button', { name: 'Frametica tools', exact: true });
  await expect(launcher.locator('svg')).toHaveClass(/lucide-box/);
  await launcher.click();
  const dock = page.locator('[data-frametica-tools] section');
  const openSettings = dock.getByRole('button', { name: 'Frametica settings' });
  await expect(dock).toHaveCSS('border-top-style', 'solid');
  await expect(dock).not.toHaveCSS('box-shadow', 'none');
  await openSettings.click();
  const dialog = page.getByRole('dialog', { name: 'Frametica settings' });
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dock).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dock).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Installed', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Display', exact: true }).click();
  await expect(dialog.getByRole('switch', { name: 'Web fullscreen' })).toBeVisible();
  await page.evaluate(() => document.documentElement.setAttribute('dark', ''));
  await expect(dialog).toHaveCSS('background-color', 'rgb(15, 15, 15)');
  await expect(dock).toHaveCSS('background-color', 'rgb(15, 15, 15)');
  await page.setViewportSize({ width: 420, height: 720 });
  const rect = await dialog.boundingBox();
  expect(rect.width).toBeLessThanOrEqual(400);
  expect(rect.x).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(openSettings).toBeFocused();
  await expect(dock).toBeVisible();
});

test('YouTube opens and copies only the current video thumbnail after a slow previous lookup', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  let releasePrevious;
  let previousStarted;
  let releaseCurrent;
  const release = new Promise((resolve) => {
    releasePrevious = resolve;
  });
  const started = new Promise((resolve) => {
    previousStarted = resolve;
  });
  const waitCurrent = new Promise((resolve) => {
    releaseCurrent = resolve;
  });
  await mockThumbnails(page, async (url) => {
    if (url.pathname.includes('AAAAAAAAAAA')) {
      previousStarted();
      await release;
    } else await waitCurrent;
  });
  await page.addInitScript(() => {
    window.open = (url) => {
      window.openedThumbnail = String(url);
      return null;
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copiedThumbnail = value;
        },
      },
    });
  });
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await started;
  await navigateYouTube(page, 'BBBBBBBBBBB');
  const launcher = page.getByRole('button', { name: 'Frametica tools', exact: true });
  const showCover = page.getByRole('button', { name: 'View cover' });
  const lightbox = page.getByRole('dialog', { name: 'Video cover' });
  async function openCover() {
    await launcher.click();
    await showCover.click();
    await expect(lightbox).toBeVisible();
  }
  await openCover();
  await expect(lightbox.getByText('Loading cover…')).toBeVisible();
  releaseCurrent();
  const open = lightbox.getByRole('button', { name: 'Open original image' });
  await expect(open).toBeEnabled();
  releasePrevious();
  await open.click();
  await lightbox.getByRole('button', { name: 'Copy cover link' }).click();
  const links = await page.evaluate(() => [window.openedThumbnail, window.copiedThumbnail]);
  expect(links).toEqual(Array(2).fill('https://i.ytimg.com/vi/BBBBBBBBBBB/sddefault.jpg'));
  expect(await lightbox.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  const cover = lightbox.getByRole('img', { name: 'Video cover' });
  await cover.hover();
  await page.mouse.wheel(0, -300);
  await expect(cover).not.toHaveAttribute('data-zoom', '1.00');
  await page.mouse.wheel(0, 500);
  await expect(cover).toHaveAttribute('data-zoom', '1.00');
  await cover.click();
  await expect(lightbox).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    lightbox.getByRole('button', { name: 'Download cover' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('cover-BBBBBBBBBBB.jpg');
  await page.mouse.click(10, 10);
  await expect(lightbox).toHaveCount(0);
  await openCover();
  await page.keyboard.press('Escape');
  await expect(lightbox).toHaveCount(0);
  await openCover();
  await lightbox.getByRole('button', { name: 'Close video cover' }).click();
  await expect(lightbox).toHaveCount(0);
});

test('the cover viewer shows a terminal error and lets the user retry the image', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  let available = false;
  await page.route('https://i.ytimg.com/vi/**', (route) => {
    if (!available) return route.abort();
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"></svg>',
    });
  });
  await page.goto(youtubeUrl);
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'Frametica tools', exact: true }).click();
  await page.getByRole('button', { name: 'View cover' }).click();
  const viewer = page.getByRole('dialog', { name: 'Video cover' });
  await expect(viewer.getByRole('alert')).toContainText('unavailable');
  available = true;
  await viewer.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(viewer.getByRole('img', { name: 'Video cover' })).toBeVisible();
});

test('YouTube previews, copies and downloads the current video share card as a PNG', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  const channelId = 'UC' + 'A'.repeat(22);
  const bannerUrl = 'https://yt3.googleusercontent.com/channel-banner.jpg';
  const ytInitialData = {
    header: {
      pageHeaderRenderer: {
        content: {
          pageHeaderViewModel: {
            banner: { imageBannerViewModel: { image: { sources: [{ url: bannerUrl, width: 1707 }] } } },
          },
        },
      },
    },
  };
  await page.route(`https://www.youtube.com/channel/${channelId}`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<script>var ytInitialData = ${JSON.stringify(ytInitialData)};</script>`,
    }),
  );
  await page.route(bannerUrl, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'access-control-allow-origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1707" height="284"><rect width="100%" height="100%" fill="lime"/></svg>',
    }),
  );
  await page.goto(youtubeUrl);
  await page.evaluate((channel) => {
    window.ytInitialPlayerResponse = {
      videoDetails: {
        videoId: 'AAAAAAAAAAA',
        title: '一段 YouTube 测试视频',
        author: 'Frametica test channel',
        channelId: channel,
        viewCount: '32100',
        lengthSeconds: '62',
      },
      microformat: { playerMicroformatRenderer: { publishDate: '2025-01-02' } },
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async ([item]) => {
          window.copiedShareCard = await item.getType('image/png');
        },
      },
    });
    const watch = document.querySelector('ytd-watch-flexy');
    watch.setAttribute('video-id', 'BBBBBBBBBBB');
    watch.insertAdjacentHTML('beforeend', '<ytd-watch-metadata><h1>Next video</h1></ytd-watch-metadata>');
  }, channelId);
  await page.addScriptTag({ path: youtube });

  const launcher = page.getByRole('button', { name: 'Frametica tools', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Video share card' });
  async function openCard() {
    await launcher.click();
    await page.getByRole('button', { name: 'Create share card' }).click();
  }

  await openCard();
  const preview = dialog.getByRole('img', { name: 'Share card for 一段 YouTube 测试视频' });
  await expect(preview).toHaveJSProperty('naturalWidth', 1200);
  await expect(preview).toHaveJSProperty('naturalHeight', 1000);
  const [red, green] = await preview.evaluate((image) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(700, 60, 1, 1).data];
  });
  expect(green).toBeGreaterThan(red + 100);
  await dialog.getByRole('button', { name: 'Copy PNG' }).click();
  await expect(dialog.getByText('PNG copied.')).toBeVisible();
  expect(await page.evaluate(() => window.copiedShareCard.type)).toBe('image/png');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('youtube-AAAAAAAAAAA-share.png');
  const png = await readFile(await download.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(1000);

  await navigateYouTube(page, 'BBBBBBBBBBB');
  await expect(dialog).toHaveCount(0);
  await openCard();
  await expect(dialog.getByRole('img', { name: 'Share card for Next video' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test('YouTube Shorts share cards follow the active reel and fall back when its portrait cover is missing', async ({
  page,
}) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  await mockThumbnails(page);
  await page.route('https://i.ytimg.com/vi/*/oardefault.jpg', (route) =>
    route.request().url().includes('AAAAAAAAAAA')
      ? route.fulfill({
          contentType: 'image/svg+xml',
          headers: { 'access-control-allow-origin': '*' },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"></svg>',
        })
      : route.abort(),
  );
  await page.goto('https://www.youtube.com/shorts/AAAAAAAAAAA?feature=share');
  await page.evaluate(() => {
    document.querySelector('ytd-watch-flexy').hidden = true;
    window.ytInitialPlayerResponse = { videoDetails: { videoId: 'CCCCCCCCCCC', title: 'Hidden watch video' } };
    document.body.insertAdjacentHTML(
      'beforeend',
      `
      <ytd-reel-video-renderer>
        <div id="shorts-player"><video class="html5-main-video"></video></div>
        <yt-shorts-video-title-view-model><h1>First overlay</h1></yt-shorts-video-title-view-model>
        <yt-reel-channel-bar-view-model><a href="/@creator/shorts">@creator</a></yt-reel-channel-bar-view-model>
        <like-button-view-model><span role="text">9.4K</span></like-button-view-model>
      </ytd-reel-video-renderer>`,
    );
    document.getElementById('shorts-player').getPlayerResponse = () => ({
      videoDetails: { videoId: 'AAAAAAAAAAA', title: 'First Short', author: 'Test creator' },
      microformat: { playerMicroformatRenderer: { viewCount: '123' } },
    });
    window.cardText = [];
    const draw = Reflect.get(CanvasRenderingContext2D.prototype, 'fillText');
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      window.cardText.push(args[0]);
      return draw.apply(this, args);
    };
  });
  await page.addScriptTag({ path: youtube });
  const dialog = page.getByRole('dialog', { name: 'Video share card' });
  async function openCard(short = true) {
    await page.getByRole('button', { name: 'Frametica tools', exact: true }).click();
    await expect(page.getByRole('button', { name: 'View subtitles' })).toHaveCount(short ? 0 : 1);
    await page.getByRole('button', { name: 'Create share card' }).click();
  }
  await page.keyboard.press('w');
  await expect(page.locator('[data-frametica-web-fullscreen]')).toHaveCount(0);
  await openCard();
  const first = dialog.getByRole('img', { name: 'Share card for First Short' });
  await expect(first).toHaveJSProperty('naturalWidth', 816);
  await expect(first).toHaveJSProperty('naturalHeight', 1659);
  expect(await page.evaluate(() => window.cardText)).toEqual(
    expect.arrayContaining(['Test creator', '123 views   ·   9.4K likes', 'youtube.com/shorts/AAAAAAAAAAA']),
  );

  await page.evaluate(() => {
    document.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/shorts/BBBBBBBBBBB');
    const reel = document.querySelector('ytd-reel-video-renderer');
    reel.data = { command: { reelWatchEndpoint: { videoId: 'BBBBBBBBBBB' } } };
    reel.querySelector('h1').textContent = 'Next Short';
    window.cardText = [];
    document.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await expect(dialog).toHaveCount(0);
  await openCard();
  await expect(dialog.getByRole('img', { name: 'Share card for Next Short' })).toHaveJSProperty('naturalHeight', 1000);
  expect(await page.evaluate(() => window.cardText)).toEqual(
    expect.arrayContaining(['@creator', 'youtube.com/shorts/BBBBBBBBBBB']),
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('youtube-BBBBBBBBBBB-share.png');
  await navigateYouTube(page, 'CCCCCCCCCCC');
  await expect(dialog).toHaveCount(0);
  await openCard(false);
  await expect(dialog.getByRole('img', { name: 'Share card for Hidden watch video' })).toBeVisible();
  expect(await page.evaluate(() => window.cardText)).toContain('youtu.be/CCCCCCCCCCC');
});

test('YouTube can retry share card generation when the cover becomes available', async ({ page }) => {
  await mockHost(page, new URL(youtubeUrl).origin);
  let available = false;
  await page.route('https://i.ytimg.com/vi/**', (route) =>
    available
      ? route.fulfill({
          contentType: 'image/svg+xml',
          headers: { 'access-control-allow-origin': '*' },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"></svg>',
        })
      : route.abort(),
  );
  await page.goto(youtubeUrl);
  await page.evaluate(() => {
    window.ytInitialPlayerResponse = { videoDetails: { videoId: 'AAAAAAAAAAA', title: 'Shareable video' } };
  });
  await page.addScriptTag({ path: youtube });
  await page.getByRole('button', { name: 'Frametica tools', exact: true }).click();
  await page.getByRole('button', { name: 'Create share card' }).click();
  const dialog = page.getByRole('dialog', { name: 'Video share card' });
  await expect(dialog.getByRole('alert')).toHaveText('The video cover is unavailable.');
  await expect(dialog.getByRole('button', { name: 'Download PNG' })).toBeDisabled();
  available = true;
  await dialog.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog.getByRole('img', { name: 'Share card for Shareable video' })).toBeVisible();
});
